package com.zeytindefteri.app;

import android.os.Handler;
import android.os.Looper;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.json.JSONObject;

/**
 * Patron Kokpiti'nin sira.zeytindefteri.tr istemcisi (Faz 2 salt okunur; yazmalar: /olaylar/okundu ve Faz 3'te
 * bildirim kaydı /patron/cihaz ile hat eşiği /patron/ayar). T3b: cari için yalnız GET /uretici ve GET /cari; patron
 * telefonu üretici ya da cari YAZMAZ.
 * Oturum çerezi (zs_oturum) PatronDepo'da Keystore ile şifreli durur; her istekte "Cookie" başlığıyla gider.
 * Origin başlığı gönderilmez. Bütün ağ çağrıları arka plan iş parçacığında (calistir) yapılır; UI iş
 * parçacığından çağrılırsa IllegalStateException. Çerez, şifre ve cevap gövdesi hiçbir yere loglanmaz.
 */
final class SiraPatronIstemci {

    /** Arka planda yapılan iş. */
    interface Is<T> {
        T yap() throws PatronYanit.Hata;
    }

    /** Sonuç UI iş parçacığında gelir: ya deger ya hata dolu. */
    interface Sonuc<T> {
        void geldi(T deger, PatronYanit.Hata hata);
    }

    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");
    private static final ExecutorService ARKA = Executors.newSingleThreadExecutor();
    private static final Handler ANA = new Handler(Looper.getMainLooper());
    private static final OkHttpClient HTTP = new OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(10, TimeUnit.SECONDS)
            .followRedirects(false)
            .build();
    /**
     * Bildirim itmesi gelince (FirebaseMessagingService arka plan iş parçacığı) kısa süreli istemci: işletim sistemi
     * servisi uzun süre beklemez. Bağlantı havuzu ortaktır.
     */
    private static final OkHttpClient KISA = HTTP.newBuilder()
            .callTimeout(8, TimeUnit.SECONDS)
            .build();
    private static final String GUN_DESENI = "\\d{4}-\\d{2}-\\d{2}";

    private final PatronDepo depo;

    SiraPatronIstemci(PatronDepo depo) {
        this.depo = depo;
    }

    /** İşi arka planda çalıştırır, sonucu ana iş parçacığına verir. */
    static <T> void calistir(Is<T> is, Sonuc<T> sonuc) {
        ARKA.execute(() -> {
            T deger = null;
            PatronYanit.Hata hata = null;
            try {
                deger = is.yap();
            } catch (PatronYanit.Hata h) {
                hata = h;
            } catch (RuntimeException e) {
                hata = PatronYanit.cevrimdisi();
            }
            final T d = deger;
            final PatronYanit.Hata h = hata;
            ANA.post(() -> sonuc.geldi(d, h));
        });
    }

    /**
     * POST /api/yaghane/giris. patron:false ise oturum kaydedilmeden PATRON_DEGIL hatası atılır;
     * patron hesabında çerez saklanır. Şifre yalnız istek gövdesinde gider; saklanmaz.
     */
    PatronYanit.Giris giris(String kullaniciAdi, String sifre) throws PatronYanit.Hata {
        arkaPlandaMi();
        JSONObject govde = new JSONObject();
        try {
            govde.put("kullanici_adi", kullaniciAdi);
            govde.put("sifre", sifre);
        } catch (Exception e) {
            throw PatronYanit.cevrimdisi();
        }
        Request istek = new Request.Builder()
                .url(SiraBulut.TABAN + "/api/yaghane/giris")
                .header("Accept", "application/json")
                .post(RequestBody.create(govde.toString(), JSON))
                .build();
        try (Response r = HTTP.newCall(istek).execute()) {
            String metin = govdeOku(r);
            if (r.code() != 200) {
                throw PatronYanit.hata(r.code(), metin, true);
            }
            String cerez = PatronYanit.oturumCerezi(r.headers("Set-Cookie"));
            PatronYanit.Giris g = PatronYanit.girisOku(metin);
            if (cerez == null || g == null) {
                throw PatronYanit.hata(502, null, true);
            }
            if (!g.patron) {
                throw PatronYanit.patronDegil();
            }
            depo.oturumKaydet(cerez, g);
            return g;
        } catch (IOException e) {
            throw PatronYanit.cevrimdisi();
        }
    }

    /** GET /api/yaghane/kokpit[?gun=]. Ham JSON (isimler şifreli) döner ve önbelleğe yazılır. */
    String kokpit(String gun) throws PatronYanit.Hata {
        String yol = "/api/yaghane/kokpit";
        if (gun != null && gun.matches(GUN_DESENI)) {
            yol = yol + "?gun=" + gun;
        }
        String metin = getir(yol);
        if (KokpitModel.oku(metin) == null) {
            throw PatronYanit.hata(502, null, false);
        }
        depo.kokpitOnbellekYaz(metin, System.currentTimeMillis());
        return metin;
    }

    /** GET /api/yaghane/olaylar?sonra=&limit=. En yeni limit kadar olayı toplayıp ham JSON olarak önbelleğe yazar. */
    String olaylar(long sonra, int limit) throws PatronYanit.Hata {
        return olaylar(sonra, limit, 0);
    }

    /** GET /api/yaghane/olaylar?sonra=&limit=. Olay sayısı pencereyi aşınca son sayfaya kadar ilerleyip en yenileri tutar. */
    String olaylar(long sonra, int limit, long bilinenSonId) throws PatronYanit.Hata {
        try {
            String birlesik = OlayModel.sonOlaylariCek(new OlayModel.SayfaKaynagi() {
                @Override
                public String getir(long s, int l) throws Exception {
                    return SiraPatronIstemci.this.getir("/api/yaghane/olaylar?sonra=" + s + "&limit=" + l);
                }
            }, sonra, bilinenSonId, limit);
            if (birlesik == null || OlayModel.oku(birlesik) == null) {
                throw PatronYanit.hata(502, null, false);
            }
            depo.olayOnbellekYaz(birlesik, System.currentTimeMillis());
            return birlesik;
        } catch (PatronYanit.Hata h) {
            throw h;
        } catch (Exception e) {
            throw PatronYanit.hata(502, null, false);
        }
    }

    /** GET /api/yaghane/bakim: makineler ve son şifreli bakım kayıtları. */
    String bakim() throws PatronYanit.Hata {
        String metin = getir("/api/yaghane/bakim?limit=50");
        if (BakimModel.oku(metin) == null) {
            throw PatronYanit.hata(502, null, false);
        }
        depo.bakimOnbellekYaz(metin, System.currentTimeMillis());
        return metin;
    }

    /** GET /api/yaghane/depo: yağ tankları, doluluklar ve emanet özeti (ham JSON). */
    String depo() throws PatronYanit.Hata {
        String metin = getir("/api/yaghane/depo?limit=50");
        if (!DepoModel.depoGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/ambalaj: 16 lt teneke ve 5 lt bidon stok durumu (ham JSON). */
    String ambalaj() throws PatronYanit.Hata {
        String metin = getir("/api/yaghane/ambalaj?limit=50");
        if (!DepoModel.ambalajGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/pirina: günlük pirina tonları (ham JSON). */
    String pirina() throws PatronYanit.Hata {
        String metin = getir("/api/yaghane/pirina?limit=30");
        if (!DepoModel.pirinaGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** Depo, ambalaj ve pirina yanıtlarını çekip yalnız HAM JSON olarak önbelleğe yazar. */
    void stokYenile() throws PatronYanit.Hata {
        arkaPlandaMi();
        String d = depo();
        String a = ambalaj();
        String p = pirina();
        depo.stokOnbellekYaz(d, a, p, System.currentTimeMillis());
    }

    // ------------------------------------------------------------------ cari (T3b, yalnız GET)

    /** GET /api/yaghane/uretici: bütün üreticiler, ham JSON (veri_sifreli). Önbelleğe cariYenile yazar. */
    String ureticiler() throws PatronYanit.Hata {
        String metin = getir("/api/yaghane/uretici");
        if (!CariOnbellek.ureticiGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/cari?sonra=&limit= (limit 1..500): bir sayfa şifreli hareket, ham JSON. */
    String cari(long sonra, int limit) throws PatronYanit.Hata {
        long s = Math.max(0, sonra);
        int l = Math.max(1, Math.min(CariOnbellek.SAYFA_LIMIT, limit));
        String metin = getir("/api/yaghane/cari?sonra=" + s + "&limit=" + l);
        if (!CariOnbellek.sayfaGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /**
     * Cari önbelleğini yeniler: üretici listesi + cari hareketleri, devam=false olana kadar sayfa sayfa (500).
     * Önbellek varsa ve bugün tam yenilendiyse yalnız son kimlikten sonrası çekilir; değilse baştan (silindi değişimi
     * kaçmasın diye günde bir tam yenileme). Yalnız HAM (şifreli) JSON yazılır. Hata olursa önbellek değişmez.
     */
    void cariYenile() throws PatronYanit.Hata {
        cariYenile(false);
    }

    /**
     * zorlaTam: Cari ve Defter ekranları açılırken baştan çekilir. Ofiste 30 dk içinde geri alınan teslim satırları
     * silindi=1 olur ve yeni kimlik almaz; artımlı çekim bunu kaçırır. Kokpit kartının arka plan yenilemesi artımlı kalır.
     */
    void cariYenile(boolean zorlaTam) throws PatronYanit.Hata {
        arkaPlandaMi();
        long simdi = System.currentTimeMillis();
        PatronDepo.CariKayit eski = depo.cariOnbellek();
        boolean tam = zorlaTam || eski == null || CariOnbellek.tamGerekli(eski.tamZaman, simdi);
        String uretici = ureticiler();
        long sonra = tam ? 0 : CariOnbellek.sonKimlik(eski.cari);
        List<String> sayfalar = new ArrayList<>();
        for (int i = 0; i < CariOnbellek.EN_COK_SAYFA; i++) {
            String sayfa = cari(sonra, CariOnbellek.SAYFA_LIMIT);
            sayfalar.add(sayfa);
            long son = CariOnbellek.sonKimlik(sayfa);
            if (!CariOnbellek.devam(sayfa) || son <= sonra) {
                break;
            }
            sonra = son;
        }
        String birlesik = CariOnbellek.birlestir(tam ? null : eski.cari, sayfalar);
        depo.cariOnbellekYaz(uretici, birlesik, simdi, tam ? simdi : eski.tamZaman);
    }

    /** POST /api/yaghane/olaylar/okundu {son_id}: patron telefonunun bu fazdaki tek yazması. Okunmamış sayıyı döner. */
    int okundu(long sonId) throws PatronYanit.Hata {
        arkaPlandaMi();
        JSONObject govde = new JSONObject();
        try {
            govde.put("son_id", Math.max(0, sonId));
        } catch (Exception e) {
            throw PatronYanit.cevrimdisi();
        }
        Request istek = oturumlu("/api/yaghane/olaylar/okundu")
                .post(RequestBody.create(govde.toString(), JSON))
                .build();
        String metin = calis(istek);
        try {
            return new JSONObject(metin).optInt("okunmamis", 0);
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * GET /api/yaghane/olaylar?sonra=&limit= bildirim için: kısa zaman aşımı, önbelleğe YAZMAZ (olay ekranının
     * önbelleği yalnız o ekranın tam listesiyle güncellenir). Ham JSON döner.
     */
    String yeniOlaylar(long sonra, int limit) throws PatronYanit.Hata {
        arkaPlandaMi();
        long s = Math.max(0, sonra);
        int l = Math.max(1, Math.min(200, limit));
        Request istek = oturumlu("/api/yaghane/olaylar?sonra=" + s + "&limit=" + l).get().build();
        String metin = calis(KISA, istek);
        if (OlayModel.oku(metin) == null) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /**
     * POST /api/yaghane/patron/cihaz {fcm, gece}: bu telefonun bildirim kaydı (Faz 3). FCM jetonu yalnız gövdede
     * gider; hiçbir yere loglanmaz.
     */
    void cihazKaydet(String fcm, boolean gece) throws PatronYanit.Hata {
        arkaPlandaMi();
        JSONObject govde = new JSONObject();
        try {
            govde.put("fcm", fcm);
            govde.put("gece", gece ? 1 : 0);
        } catch (Exception e) {
            throw PatronYanit.cevrimdisi();
        }
        Request istek = oturumlu("/api/yaghane/patron/cihaz")
                .post(RequestBody.create(govde.toString(), JSON))
                .build();
        calis(istek);
    }

    /** DELETE /api/yaghane/patron/cihaz {fcm}: bildirimler kapatılınca ve çıkışta kayıt silinir. */
    void cihazSil(String fcm) throws PatronYanit.Hata {
        arkaPlandaMi();
        JSONObject govde = new JSONObject();
        try {
            govde.put("fcm", fcm);
        } catch (Exception e) {
            throw PatronYanit.cevrimdisi();
        }
        Request istek = oturumlu("/api/yaghane/patron/cihaz")
                .delete(RequestBody.create(govde.toString(), JSON))
                .build();
        calis(istek);
    }

    /** POST /api/yaghane/patron/ayar {hat_esik_dk}: null = hat uyarısı kapalı. Sunucunun yazdığı değer döner. */
    Integer hatEsigiYaz(Integer dakika) throws PatronYanit.Hata {
        arkaPlandaMi();
        JSONObject govde = new JSONObject();
        try {
            govde.put("hat_esik_dk", dakika == null ? JSONObject.NULL : dakika);
        } catch (Exception e) {
            throw PatronYanit.cevrimdisi();
        }
        Request istek = oturumlu("/api/yaghane/patron/ayar")
                .post(RequestBody.create(govde.toString(), JSON))
                .build();
        String metin = calis(istek);
        try {
            JSONObject ayar = new JSONObject(metin).optJSONObject("ayar");
            Double d = KokpitModel.sayi(ayar, "hat_esik_dk");
            return d == null ? null : d.intValue();
        } catch (Exception e) {
            throw PatronYanit.hata(502, null, false);
        }
    }

    /** POST /api/yaghane/cikis. Ağ hatası yok sayılır; yerel silme çağıranın (PatronDepo.cikis) işidir. */
    void cikis() {
        arkaPlandaMi();
        String cerez = depo.cerez();
        if (cerez == null) {
            return;
        }
        Request istek = new Request.Builder()
                .url(SiraBulut.TABAN + "/api/yaghane/cikis")
                .header("Cookie", PatronYanit.CEREZ_ADI + "=" + cerez)
                .post(RequestBody.create("{}", JSON))
                .build();
        try (Response r = HTTP.newCall(istek).execute()) {
            govdeOku(r);
        } catch (IOException e) {
            // Sunucuya ulaşılamasa da yerel oturum silinir; sunucudaki oturum süresi dolunca kapanır.
            return;
        }
    }

    private String getir(String yol) throws PatronYanit.Hata {
        arkaPlandaMi();
        Request istek = oturumlu(yol).get().build();
        return calis(istek);
    }

    // ------------------------------------------------------------------ kasa (T4b, yalnız GET)

    /** GET /api/yaghane/kasa?gun=&sonra=&limit= (limit 1..500): bir sayfa şifreli kasa satırı, ham JSON. */
    String kasaSayfasi(String gun, long sonra, int limit) throws PatronYanit.Hata {
        if (!KasaOnbellek.gecerliGun(gun)) {
            throw PatronYanit.hata(400, null, false);
        }
        long s = Math.max(0L, sonra);
        int l = Math.max(1, Math.min(KasaOnbellek.SAYFA_LIMIT, limit));
        String metin = getir("/api/yaghane/kasa?gun=" + gun + "&sonra=" + s + "&limit=" + l);
        if (!KasaOnbellek.sayfaGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/gun-kapanis?gun=: seçilen günün şifreli kapanışı (veya null), ham JSON. */
    String kasaKapanis(String gun) throws PatronYanit.Hata {
        if (!KasaOnbellek.gecerliGun(gun)) {
            throw PatronYanit.hata(400, null, false);
        }
        String metin = getir("/api/yaghane/gun-kapanis?gun=" + gun);
        if (!KasaOnbellek.kapanisGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/gun-kapanis?son=1&once=: devir için seçilen günden önceki en yeni kapanış, ham JSON. */
    String kasaOncekiKapanis(String onceGun) throws PatronYanit.Hata {
        if (!KasaOnbellek.gecerliGun(onceGun)) {
            throw PatronYanit.hata(400, null, false);
        }
        String metin = getir("/api/yaghane/gun-kapanis?son=1&once=" + onceGun);
        if (!KasaOnbellek.kapanisListesiGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/kasa-acilis?gun=: gün içi şifreli açılış devri (veya null), ham JSON. */
    String kasaAcilis(String gun) throws PatronYanit.Hata {
        if (!KasaOnbellek.gecerliGun(gun)) {
            throw PatronYanit.hata(400, null, false);
        }
        String metin = getir("/api/yaghane/kasa-acilis?gun=" + gun);
        if (!KasaOnbellek.acilisGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /**
     * Seçilen kasa günü için kasa hareketlerini, gün sonu kapanışlarını ve açılış devrini çeker;
     * ham (şifreli) JSON'u önbelleğe yazar. /kasa-acilis 503 GOC_GEREKLI dönerse eski yola (önceki kapanış) düşer;
     * başka hatada eksik veriyi doğruymuş gibi kaydetmez.
     */
    void kasaYenile(String gun, boolean bugunMu) throws PatronYanit.Hata {
        arkaPlandaMi();
        if (!KasaOnbellek.gecerliGun(gun)) {
            throw PatronYanit.hata(400, null, false);
        }
        List<String> sayfalar = new ArrayList<>();
        long sonra = 0L;
        String sonKasaGunu = null;
        for (int i = 0; i < KasaOnbellek.EN_COK_SAYFA; i++) {
            String sayfa = kasaSayfasi(gun, sonra, KasaOnbellek.SAYFA_LIMIT);
            sayfalar.add(sayfa);
            String kg = KasaOnbellek.kasaGunuOku(sayfa);
            if (kg != null) {
                sonKasaGunu = kg;
            }
            long son = KasaOnbellek.sonKimlik(sayfa);
            if (!KasaOnbellek.devam(sayfa) || son <= sonra) {
                break;
            }
            sonra = son;
        }
        String kapanisJson = kasaKapanis(gun);
        String oncekiJson = kasaOncekiKapanis(gun);
        String acilisJson = null;
        try {
            acilisJson = kasaAcilis(gun);
        } catch (PatronYanit.Hata h) {
            if (!KasaOnbellek.acilisGocEksik(h)) {
                throw h;
            }
        }
        String birlesik = KasaOnbellek.birlestir(sayfalar, sonKasaGunu);
        depo.kasaOnbellekYaz(gun, birlesik, kapanisJson, oncekiJson, acilisJson, System.currentTimeMillis(), bugunMu);
    }

    // ------------------------------------------------------------------ rapor (T9, yalnız GET)

    /** GET /api/yaghane/rapor?bas=&son=: anonim günlük toplamlar ve ayar özetleri, ham JSON. */
    String rapor(String bas, String son) throws PatronYanit.Hata {
        String yol = "/api/yaghane/rapor";
        if (RaporModel.gecerliGun(bas) && RaporModel.gecerliGun(son)) {
            yol = "/api/yaghane/rapor?bas=" + bas + "&son=" + son;
        }
        String metin = getir(yol);
        if (!RaporModel.raporGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/kasa?bas=&son=&sonra=&limit=: aralıktaki şifreli kasa satırları, ham JSON. */
    String kasaAralikSayfasi(String bas, String son, long sonra, int limit) throws PatronYanit.Hata {
        if (!RaporModel.gecerliGun(bas) || !RaporModel.gecerliGun(son)) {
            throw PatronYanit.hata(400, null, false);
        }
        long s = Math.max(0L, sonra);
        int l = Math.max(1, Math.min(KasaOnbellek.SAYFA_LIMIT, limit));
        String metin = getir("/api/yaghane/kasa?bas=" + bas + "&son=" + son + "&sonra=" + s + "&limit=" + l);
        if (!KasaOnbellek.sayfaGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/depo?bas=&son=&sonra=&limit=: aralıktaki tank hareketleri, ham JSON. */
    String depoAralikSayfasi(String bas, String son, long sonra, int limit) throws PatronYanit.Hata {
        if (!RaporModel.gecerliGun(bas) || !RaporModel.gecerliGun(son)) {
            throw PatronYanit.hata(400, null, false);
        }
        long s = Math.max(0L, sonra);
        int l = Math.max(1, Math.min(KasaOnbellek.SAYFA_LIMIT, limit));
        String metin = getir("/api/yaghane/depo?bas=" + bas + "&son=" + son + "&sonra=" + s + "&limit=" + l);
        if (!RaporModel.depoSayfasiGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /** GET /api/yaghane/pirina?bas=&son=&limit=365: aralıktaki pirina günleri, ham JSON. */
    String pirinaAralik(String bas, String son) throws PatronYanit.Hata {
        if (!RaporModel.gecerliGun(bas) || !RaporModel.gecerliGun(son)) {
            throw PatronYanit.hata(400, null, false);
        }
        String metin = getir("/api/yaghane/pirina?bas=" + bas + "&son=" + son + "&limit=365");
        if (!RaporModel.pirinaGecerli(metin)) {
            throw PatronYanit.hata(502, null, false);
        }
        return metin;
    }

    /**
     * Seçilen dönem için rapor verilerini (ve açıksa kasa/cari/depo/pirina ham JSON'larını) çekip önbelleğe yazar.
     * Şifreli kasa/cari satırları ham hâliyle saklanır; çözülmüş hiçbir değer diske yazılmaz.
     */
    void raporYenile(String donem, String bugunTahmin, boolean parolaHazir) throws PatronYanit.Hata {
        arkaPlandaMi();
        String normDonem = RaporModel.donemNormalize(donem);
        String ilkBas = null;
        String ilkSon = null;
        if (RaporModel.gecerliGun(bugunTahmin)) {
            RaporModel.Aralik tahmin = RaporModel.donemAraligi(bugunTahmin, normDonem);
            ilkBas = tahmin.bas;
            ilkSon = tahmin.son;
        }
        String raporJson = rapor(ilkBas, ilkSon);
        String bugun = RaporModel.raporBugunOku(raporJson);
        if (bugun == null) {
            throw PatronYanit.hata(502, null, false);
        }
        RaporModel.Aralik aralik = RaporModel.donemAraligi(bugun, normDonem);
        String gelenBas = RaporModel.raporBasOku(raporJson);
        String gelenSon = RaporModel.raporSonOku(raporJson);
        if (!aralik.bas.equals(gelenBas) || !aralik.son.equals(gelenSon)) {
            raporJson = rapor(aralik.bas, aralik.son);
        }
        boolean kasaAcik = RaporModel.raporAyarAcikMi(raporJson, "kasa_acik");
        boolean kasaDefteri = RaporModel.raporAyarAcikMi(raporJson, "kasa_defteri");
        boolean stokAcik = RaporModel.raporAyarAcikMi(raporJson, "stok_acik");

        String kasaJson = null;
        if (kasaAcik && parolaHazir) {
            if (kasaDefteri) {
                List<String> sayfalar = new ArrayList<>();
                long sonra = 0L;
                for (int i = 0; i < KasaOnbellek.EN_COK_SAYFA; i++) {
                    String sayfa = kasaAralikSayfasi(aralik.bas, aralik.son, sonra, KasaOnbellek.SAYFA_LIMIT);
                    sayfalar.add(sayfa);
                    long sonId = KasaOnbellek.sonKimlik(sayfa);
                    if (!KasaOnbellek.devam(sayfa) || sonId <= sonra) {
                        break;
                    }
                    sonra = sonId;
                }
                kasaJson = KasaOnbellek.birlestir(sayfalar, null);
            }
            cariYenile(true);
        }

        String depoJson = null;
        String pirinaJson = null;
        if (stokAcik) {
            List<String> depoSayfalar = new ArrayList<>();
            long sonra = 0L;
            for (int i = 0; i < KasaOnbellek.EN_COK_SAYFA; i++) {
                String sayfa = depoAralikSayfasi(aralik.bas, aralik.son, sonra, KasaOnbellek.SAYFA_LIMIT);
                depoSayfalar.add(sayfa);
                long sonId = RaporModel.depoSonKimlik(sayfa);
                if (RaporModel.depoHareketSayisi(sayfa) < KasaOnbellek.SAYFA_LIMIT || sonId <= sonra) {
                    break;
                }
                sonra = sonId;
            }
            depoJson = RaporModel.birlestirDepoSayfalari(depoSayfalar);
            pirinaJson = pirinaAralik(aralik.bas, aralik.son);
        }

        depo.raporOnbellekYaz(normDonem, raporJson, kasaJson, depoJson, pirinaJson, System.currentTimeMillis());
    }

    private Request.Builder oturumlu(String yol) throws PatronYanit.Hata {
        String cerez = depo.cerez();
        if (cerez == null) {
            throw PatronYanit.hata(401, null, false);
        }
        return new Request.Builder()
                .url(SiraBulut.TABAN + yol)
                .header("Accept", "application/json")
                .header("Cookie", PatronYanit.CEREZ_ADI + "=" + cerez);
    }

    private String calis(Request istek) throws PatronYanit.Hata {
        return calis(HTTP, istek);
    }

    private String calis(OkHttpClient istemci, Request istek) throws PatronYanit.Hata {
        try (Response r = istemci.newCall(istek).execute()) {
            String metin = govdeOku(r);
            if (r.code() == 200) {
                return metin;
            }
            PatronYanit.Hata h = PatronYanit.hata(r.code(), metin, false);
            if (h.tur == PatronYanit.Tur.OTURUM_YOK) {
                depo.cerezSil();
            }
            throw h;
        } catch (IOException e) {
            throw PatronYanit.cevrimdisi();
        }
    }

    private static String govdeOku(Response r) throws IOException {
        ResponseBody b = r.body();
        return b == null ? "" : b.string();
    }

    private static void arkaPlandaMi() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            throw new IllegalStateException("AG_UI_IS_PARCACIGINDA");
        }
    }
}
