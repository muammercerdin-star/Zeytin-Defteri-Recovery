package com.zeytindefteri.app;

import android.os.Handler;
import android.os.Looper;

import java.io.IOException;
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
 * Patron Kokpiti'nin sira.zeytindefteri.tr istemcisi (Faz 2, salt okunur; tek yazma /olaylar/okundu).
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
     * POST /api/yaghane/giris. Çerez saklanır; patron:false ise oturum saklanır ama PATRON_DEGIL hatası atılır.
     * Şifre yalnız istek gövdesinde gider; saklanmaz.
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
            depo.oturumKaydet(cerez, g);
            if (!g.patron) {
                throw PatronYanit.patronDegil();
            }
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

    /** GET /api/yaghane/olaylar?sonra=&limit=. Ham JSON döner ve önbelleğe yazılır. */
    String olaylar(long sonra, int limit) throws PatronYanit.Hata {
        long s = Math.max(0, sonra);
        int l = Math.max(1, Math.min(200, limit));
        String metin = getir("/api/yaghane/olaylar?sonra=" + s + "&limit=" + l);
        if (OlayModel.oku(metin) == null) {
            throw PatronYanit.hata(502, null, false);
        }
        depo.olayOnbellekYaz(metin, System.currentTimeMillis());
        return metin;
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
        try (Response r = HTTP.newCall(istek).execute()) {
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
