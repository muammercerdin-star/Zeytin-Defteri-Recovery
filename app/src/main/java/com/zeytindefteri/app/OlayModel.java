package com.zeytindefteri.app;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * GET /api/yaghane/olaylar cevabı ve her olayın Türkçe tek satırlık metni (saf Java + org.json).
 * Olaylarda telefon ya da tutar yoktur: kod, sayılar, sıra no, işlemi yapan kullanıcı adı ve sıranın fabrika
 * anahtarıyla şifreli adı (ad_sifreli). Ad yalnız telefonda, adlariCoz ile çözülür; çözülmüş ad diske yazılmaz.
 */
final class OlayModel {

    static final String IPTAL = "IPTAL";
    static final String KILO_DEGISTI = "KILO_DEGISTI";
    static final String TARIFE_ALTI = "TARIFE_ALTI";
    static final String KASA_SILINDI = "KASA_SILINDI";
    static final String HAT_DURDU = "HAT_DURDU";
    static final String RANDIMAN = "RANDIMAN";
    /** T3a/T3b: ofiste ters kayıt (tutar ve isim olayda yok). */
    static final String CARI_DUZELTME = "CARI_DUZELTME";
    /** Gelecek iş emirleri için şimdiden metni hazır kodlar (goc-olay-kod.sql). */
    static final String KASA_EZILDI = "KASA_EZILDI";
    static final String KAPANIS_DEGISTI = "KAPANIS_DEGISTI";
    static final String STOK_UYARI = "STOK_UYARI";
    static final String TARTIM_DEGISTI = "TARTIM_DEGISTI";
    /** T11: otomatik SMS gönderimi sağlayıcı hatası / bakiye / limit nedeniyle durdu. */
    static final String SMS_DURDU = "SMS_DURDU";
    static final String BAKIM_UYARI = "BAKIM_UYARI";
    static final String ARIZA_KAYDI = "ARIZA_KAYDI";
    /** /olaylar ucundan gelebilen ek denetim kodları (iz.mjs UYARI_OLAY_KOSULU). */
    static final String DESTEK_ACILDI = "DESTEK_ACILDI";
    static final String DESTEK_KAPANDI = "DESTEK_KAPANDI";
    static final String DESTEK_ISLEM = "DESTEK_ISLEM";
    static final String CIHAZ_EKLENDI = "CIHAZ_EKLENDI";
    static final String CIHAZ_IPTAL = "CIHAZ_IPTAL";
    static final String KAYIT_DUZELTILDI = "KAYIT_DUZELTILDI";

    /** Bir istekte en çok bu kadar olay (sunucu sınırı 200). */
    static final int PENCERE = 200;
    /** Pencere aşımında sayfalama üst sınırı (50 × 200 = 10.000 uyarı). */
    static final int EN_COK_SAYFA = 50;

    /** Bir sayfa olay JSON'u getiren kaynak (ağ ya da test taklidi). */
    interface SayfaKaynagi {
        String getir(long sonra, int limit) throws Exception;
    }

    /** Patron bildiriminin kilit ekranı (herkese açık) sürümü: içerik yok (Faz 3). */
    static final String KILIT_METNI = "Yağhane: yeni uyarı";
    /** Tek yeni uyarıda bildirim başlığı. */
    static final String TEK_UYARI_BASLIGI = "Yağhane uyarısı";

    /** Bir olay satırı. */
    static final class Olay {
        final long id;
        final long zaman;
        final String kod;
        final Integer siraNo;
        final Double eski;
        final Double yeni;
        final String kullaniciAdi;
        final String adSifreli;
        /** Çözülmüş müşteri adı; anahtar yoksa ya da çözülemezse null. */
        final String ad;
        /** Makine adı (BAKIM_UYARI, ARIZA_KAYDI olaylarında); diğerlerinde null. */
        final String makineAd;
        String stokTur;
        String tankAd;

        Olay(long id, long zaman, String kod, Integer siraNo, Double eski, Double yeni, String kullaniciAdi) {
            this(id, zaman, kod, siraNo, eski, yeni, kullaniciAdi, null, null);
        }

        Olay(long id, long zaman, String kod, Integer siraNo, Double eski, Double yeni, String kullaniciAdi,
                String adSifreli, String ad) {
            this.id = id;
            this.zaman = zaman;
            this.kod = kod == null ? "" : kod;
            this.siraNo = siraNo;
            this.eski = eski;
            this.yeni = yeni;
            this.kullaniciAdi = kullaniciAdi;
            this.adSifreli = adSifreli;
            this.ad = ad;
            this.makineAd = null;
        }

        Olay(long id, long zaman, String kod, Integer siraNo, Double eski, Double yeni, String kullaniciAdi,
                String adSifreli, String ad, String makineAd) {
            this.id = id;
            this.zaman = zaman;
            this.kod = kod == null ? "" : kod;
            this.siraNo = siraNo;
            this.eski = eski;
            this.yeni = yeni;
            this.kullaniciAdi = kullaniciAdi;
            this.adSifreli = adSifreli;
            this.ad = ad;
            this.makineAd = makineAd;
        }

        Olay(long id, long zaman, String kod, Integer siraNo, Double eski, Double yeni,
                String kullaniciAdi, String tankAd, String stokTur, boolean stok) {
            this(id, zaman, kod, siraNo, eski, yeni, kullaniciAdi, null, null);
            this.tankAd = tankAd;
            this.stokTur = stokTur;
        }

        /** Aynı olay, şifreli adı çözülmüş hâliyle (anahtar null ya da çözülemezse ad null kalır). */
        Olay adiCozulmus(byte[] adAnahtari, String kisaAd) {
            if (adAnahtari == null || kisaAd == null || adSifreli == null) {
                return this;
            }
            String cozulen = FabrikaAnahtari.adCoz(adAnahtari, kisaAd, adSifreli);
            if (cozulen == null || cozulen.isEmpty()) {
                return this;
            }
            return new Olay(id, zaman, kod, siraNo, eski, yeni, kullaniciAdi, adSifreli, cozulen);
        }
    }

    final List<Olay> olaylar;
    final int okunmamis;

    private OlayModel(List<Olay> olaylar, int okunmamis) {
        this.olaylar = Collections.unmodifiableList(olaylar);
        this.okunmamis = okunmamis;
    }

    /** Ham JSON'u okur; bozuksa null. */
    static OlayModel oku(String json) {
        if (json == null) {
            return null;
        }
        try {
            JSONObject o = new JSONObject(json);
            List<Olay> l = new ArrayList<>();
            JSONArray dizi = o.optJSONArray("olaylar");
            if (dizi != null) {
                for (int i = 0; i < dizi.length(); i++) {
                    JSONObject x = dizi.optJSONObject(i);
                    if (x != null) {
                        l.add(satir(x));
                    }
                }
            }
            int okunmamis = (int) KokpitModel.uzun(o, "okunmamis", 0);
            return new OlayModel(l, okunmamis);
        } catch (Exception e) {
            return null;
        }
    }

    private static Olay satir(JSONObject x) {
        long id = KokpitModel.uzun(x, "id", 0);
        long zaman = KokpitModel.uzun(x, "zaman", 0);
        String kod = KokpitModel.metin(x, "kod");
        Double no = KokpitModel.sayi(x, "sira_no");
        Integer siraNo = no == null ? null : no.intValue();
        Double eski = KokpitModel.sayi(x, "eski");
        Double yeni = KokpitModel.sayi(x, "yeni");
        String kim = KokpitModel.metin(x, "kullanici_adi");
        String adSifreli = KokpitModel.metin(x, "ad_sifreli");
        String makineAd = KokpitModel.metin(x, "makine_ad");
        String stokTur = KokpitModel.metin(x, "stok_tur");
        if (stokTur != null) {
            return new Olay(id, zaman, kod, siraNo, eski, yeni, kim, KokpitModel.metin(x, "tank_ad"), stokTur, true);
        }
        if (makineAd != null) {
            return new Olay(id, zaman, kod, siraNo, eski, yeni, kim, adSifreli, null, makineAd);
        }
        return new Olay(id, zaman, kod, siraNo, eski, yeni, kim, adSifreli, null);
    }

    /** En büyük olay kimliği (okundu işareti için); liste boşsa 0. */
    long sonId() {
        long son = 0;
        for (Olay o : olaylar) {
            son = Math.max(son, o.id);
        }
        return son;
    }

    /** Yeniden eskiye sıralı kopya (ekranda en yeni üstte). */
    List<Olay> yenidenEskiye() {
        List<Olay> l = new ArrayList<>(olaylar);
        Collections.reverse(l);
        return l;
    }

    /**
     * Tek satır metin:
     * IPTAL → "Sıra 4 iptal edildi (200 kg) · ofis1 · 14:20" (adı çözülmüşse "Sıra 4 · Ayşe Öztürk iptal edildi …")
     * KILO_DEGISTI → "Sıra 3 kilo değişti: 390 → 410 kg · ofis1 · 14:25"
     * HAT_DURDU → "Hat 45 dakikadır durdu · 14:20" (dakika yoksa "Hat durdu · 14:20")
     * RANDIMAN → "Sıra 7 randıman düşük: 6,1 kg/lt (7 günlük ort. 5,0) · 14:25" (değer yoksa genel metin)
     * TARIFE_ALTI → "Sıra 6 · Mehmet Kaya tarife altı: 4,2 TL/kg (tarife 5 TL/kg) · 16:10" (eski = tarife, yeni =
     *   uygulanan; ad çözülemezse yalnız sıra no; iş emrindeki metin gibi kullanıcı adı yazılmaz; değer yoksa genel metin)
     * CARI_DUZELTME → "Cari kaydı düzeltildi (ters kayıt) · ofis1 · 17:05" (olayda tutar ve isim yok; uydurulmaz)
     * diğerleri → "Sıra 4 · Kasa kaydı silindi · ofis1 · 14:20" (olmayan parçalar atlanır; KASA_EZILDI, KAPANIS_DEGISTI,
     *   STOK_UYARI, TARTIM_DEGISTI de bu genel biçimde, kullanıcı ve saatle).
     * SMS_DURDU → "Otomatik SMS gönderimi durdu — bakiye veya limit kontrol edin · 14:20"
     */
    static String metin(Olay o) {
        String kasaMetni = OlayKasaMetin.metin(o);
        if (kasaMetni != null) {
            return kasaMetni;
        }
        String stokMetni = OlayStokMetin.metin(o);
        if (stokMetni != null) {
            return stokMetni;
        }
        StringBuilder b = new StringBuilder();
        if (TARIFE_ALTI.equals(o.kod) && o.eski != null && o.yeni != null) {
            b.append(siraOnEki(o)).append(" tarife altı: ");
            b.append(KokpitModel.sayiYaz(o.yeni, 0, 2)).append(" TL/kg (tarife ");
            b.append(KokpitModel.sayiYaz(o.eski, 0, 2)).append(" TL/kg)");
            if (o.zaman > 0) {
                b.append(" · ").append(KokpitModel.saat(o.zaman));
            }
            return b.toString();
        }
        if (CARI_DUZELTME.equals(o.kod)) {
            b.append(etiket(o.kod));
        } else if (IPTAL.equals(o.kod)) {
            b.append(siraOnEki(o)).append(" iptal edildi");
            if (o.eski != null) {
                b.append(" (").append(KokpitModel.kg(o.eski)).append(')');
            }
        } else if (KILO_DEGISTI.equals(o.kod)) {
            b.append(siraOnEki(o)).append(" kilo değişti: ");
            b.append(sayi(o.eski)).append(" → ").append(sayi(o.yeni)).append(" kg");
        } else if (HAT_DURDU.equals(o.kod) && o.eski != null) {
            b.append("Hat ").append(KokpitModel.sayiYaz(o.eski, 0, 0)).append(" dakikadır durdu");
        } else if (RANDIMAN.equals(o.kod) && o.eski != null && o.yeni != null) {
            b.append(siraOnEki(o)).append(" randıman düşük: ");
            b.append(KokpitModel.sayiYaz(o.yeni, 1, 1)).append(" kg/lt (7 günlük ort. ");
            b.append(KokpitModel.sayiYaz(o.eski, 1, 1)).append(')');
        } else if (BAKIM_UYARI.equals(o.kod)) {
            String ad = o.makineAd != null && !o.makineAd.isEmpty() ? o.makineAd : "Makine";
            String kalan = o.eski != null ? KokpitModel.sayiYaz(o.eski, 0, 1) : "?";
            b.append(ad).append(" bakımına ").append(kalan).append(" saat kaldı");
        } else if (ARIZA_KAYDI.equals(o.kod)) {
            String ad = o.makineAd != null && !o.makineAd.isEmpty() ? o.makineAd : "Makine";
            b.append(ad).append(" arıza kaydı girildi");
        } else {
            if (o.siraNo != null) {
                b.append(siraOnEki(o)).append(" · ");
            }
            b.append(etiket(o.kod));
        }
        if (o.kullaniciAdi != null && !o.kullaniciAdi.isEmpty()) {
            b.append(" · ").append(o.kullaniciAdi);
        }
        if (o.zaman > 0) {
            b.append(" · ").append(KokpitModel.saat(o.zaman));
        }
        return b.toString();
    }

    /** Kod etiketi (genel metin). */
    static String etiket(String kod) {
        if (IPTAL.equals(kod)) {
            return "İptal";
        }
        if (KILO_DEGISTI.equals(kod)) {
            return "Kilo değişti";
        }
        if (TARIFE_ALTI.equals(kod)) {
            return "Tarife altı ücret";
        }
        if (KASA_SILINDI.equals(kod)) {
            return "Kasa kaydı silindi";
        }
        if (HAT_DURDU.equals(kod)) {
            return "Hat durdu";
        }
        if (RANDIMAN.equals(kod)) {
            return "Randıman uyarısı";
        }
        if (CARI_DUZELTME.equals(kod)) {
            return "Cari kaydı düzeltildi (ters kayıt)";
        }
        if (KASA_EZILDI.equals(kod)) {
            return "Kasa kaydı aynı anda değiştirildi";
        }
        if (KAPANIS_DEGISTI.equals(kod)) {
            return "Gün sonu kapanışı değiştirildi";
        }
        if (STOK_UYARI.equals(kod)) {
            return "Stok uyarısı";
        }
        if (TARTIM_DEGISTI.equals(kod)) {
            return "Tartım değiştirildi";
        }
        if (SMS_DURDU.equals(kod)) {
            return "Otomatik SMS gönderimi durdu — bakiye veya limit kontrol edin";
        }
        if (BAKIM_UYARI.equals(kod)) {
            return "Bakım zamanı yaklaşıyor";
        }
        if (ARIZA_KAYDI.equals(kod)) {
            return "Arıza kaydı";
        }
        if (DESTEK_ACILDI.equals(kod)) {
            return "Destek açıldı";
        }
        if (DESTEK_KAPANDI.equals(kod)) {
            return "Destek kapandı";
        }
        if (DESTEK_ISLEM.equals(kod)) {
            return "Destek işlemi";
        }
        if (CIHAZ_EKLENDI.equals(kod)) {
            return "Cihaz eklendi";
        }
        if (CIHAZ_IPTAL.equals(kod)) {
            return "Cihaz iptal edildi";
        }
        if (KAYIT_DUZELTILDI.equals(kod)) {
            return "Kayıt düzeltildi";
        }
        return kod == null || kod.isEmpty() ? "Olay" : "Olay: " + kod;
    }

    /**
     * Birden fazla ham /olaylar JSON sayfasını birleştirir, kimliğe göre tekilleştirir ve en yeni (kimliği en büyük)
     * pencere kadar olayı artan kimlik sırasıyla ham JSON olarak döner. Şifreli alanlar (ad_sifreli) çözülmeden korunur.
     */
    static String sonPencereJson(List<String> sayfalar, int pencere) {
        int sinir = Math.max(1, pencere);
        Map<Long, JSONObject> sirali = new TreeMap<>();
        int okunmamis = 0;
        if (sayfalar != null) {
            for (String s : sayfalar) {
                if (s == null) {
                    continue;
                }
                try {
                    JSONObject o = new JSONObject(s);
                    okunmamis = (int) KokpitModel.uzun(o, "okunmamis", okunmamis);
                    JSONArray dizi = o.optJSONArray("olaylar");
                    if (dizi == null) {
                        continue;
                    }
                    for (int i = 0; i < dizi.length(); i++) {
                        JSONObject x = dizi.optJSONObject(i);
                        if (x == null) {
                            continue;
                        }
                        long id = KokpitModel.uzun(x, "id", 0);
                        if (id > 0) {
                            sirali.put(id, x);
                        }
                    }
                } catch (Exception e) {
                    continue;
                }
            }
        }
        List<JSONObject> tumu = new ArrayList<>(sirali.values());
        int bas = Math.max(0, tumu.size() - sinir);
        JSONArray outDizi = new JSONArray();
        for (int i = bas; i < tumu.size(); i++) {
            outDizi.put(tumu.get(i));
        }
        JSONObject out = new JSONObject();
        try {
            out.put("olaylar", outDizi);
            out.put("okunmamis", okunmamis);
        } catch (Exception e) {
            return "{\"olaylar\":[],\"okunmamis\":0}";
        }
        return out.toString();
    }

    /**
     * /api/yaghane/olaylar eskiden yeniye (ORDER BY id LIMIT ?) döner. Olay sayısı pencereyi aştığında tek istek
     * en eski olayları getirir; bu yardımcı son sayfaya kadar ilerleyip en yeni pencere kadar olayı toplar.
     */
    static String sonOlaylariCek(SayfaKaynagi kaynak, long baslangicSonra, long bilinenSonId, int pencere)
            throws Exception {
        int l = Math.max(1, Math.min(PENCERE, pencere));
        long sonra = Math.max(0, baslangicSonra);
        List<String> sayfalar = new ArrayList<>();
        boolean siniraDayandi = false;
        for (int i = 0; i < EN_COK_SAYFA; i++) {
            String sayfa = kaynak.getir(sonra, l);
            OlayModel m = oku(sayfa);
            if (m == null) {
                return null;
            }
            sayfalar.add(sayfa);
            if (m.olaylar.size() < l) {
                break;
            }
            long son = m.sonId();
            if (son <= sonra) {
                break;
            }
            sonra = son;
            if (i == EN_COK_SAYFA - 1) {
                siniraDayandi = true;
            }
        }
        if (siniraDayandi && bilinenSonId > sonra) {
            long atla = Math.max(sonra, bilinenSonId - l);
            String sonSayfa = kaynak.getir(atla, l);
            if (oku(sonSayfa) != null) {
                sayfalar.add(sonSayfa);
            }
        }
        return sonPencereJson(sayfalar, l);
    }

    /**
     * Patron bildiriminin başlığı: okunmamış uyarı sayısı 1 ya da daha azsa "Yağhane uyarısı", çoksa "3 yeni uyarı".
     * Bildirim tek ve sabit etiketlidir; her yeni olayda başlık sayıyla güncellenir.
     */
    static String bildirimBasligi(int okunmamis) {
        if (okunmamis <= 1) {
            return TEK_UYARI_BASLIGI;
        }
        return okunmamis + " yeni uyarı";
    }

    /** Bütün olayların adları çözülmüş kopyası; anahtar yoksa aynı model döner. */
    OlayModel adlariCoz(byte[] adAnahtari, String kisaAd) {
        if (adAnahtari == null || kisaAd == null) {
            return this;
        }
        List<Olay> l = new ArrayList<>();
        for (Olay o : olaylar) {
            l.add(o.adiCozulmus(adAnahtari, kisaAd));
        }
        return new OlayModel(l, okunmamis);
    }

    /** Listedeki en yeni (kimliği en büyük) olay; liste boşsa null. */
    Olay enYeni() {
        Olay son = null;
        for (Olay o : olaylar) {
            if (son == null || o.id > son.id) {
                son = o;
            }
        }
        return son;
    }

    /** "Sıra 4" ya da adı çözülmüşse "Sıra 4 · Ayşe Öztürk"; sıra no yoksa "Bir sıra". */
    private static String siraOnEki(Olay o) {
        String on = o.siraNo == null ? "Bir sıra" : "Sıra " + o.siraNo;
        if (o.ad == null || o.ad.isEmpty()) {
            return on;
        }
        return on + " · " + o.ad;
    }

    private static String sayi(Double d) {
        return d == null ? "?" : KokpitModel.sayiYaz(d, 0, 1);
    }
}
