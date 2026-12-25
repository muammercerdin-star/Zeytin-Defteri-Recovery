package com.zeytindefteri.app;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Fabrika istasyon modu tercihi (S5).
 * Yalnız iki değer saklanır: istasyon modunun açık olup olmadığı ve son istasyon göreli yolu
 * (/yaghane/ofis.html, /yaghane/havuzcu.html veya /yaghane/tv.html).
 * Kurulum QR gizli parçası, fabrika anahtarı ve oturum çerezi buraya ASLA yazılmaz.
 * Bu tercih dosyası Google yedeğine ve cihaz aktarımına girmez (res/xml/push_*_rules.xml).
 */
final class IstasyonDepo {

    static final String PREF = "zd_istasyon";
    private static final String K_ACIK = "acik";
    private static final String K_SON_YOL = "son_yol";

    private IstasyonDepo() {
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }

    static boolean acikMi(Context context) {
        return prefs(context).getBoolean(K_ACIK, false);
    }

    static String sonYol(Context context) {
        return prefs(context).getString(K_SON_YOL, "");
    }

    /** İstasyon modu açık ve kayıtlı yol geçerliyse tam adresi döner; yoksa null. */
    static String acilisAdresi(Context context) {
        if (!acikMi(context)) {
            return null;
        }
        return IstasyonQr.tamAdres(sonYol(context));
    }

    /**
     * Web kurulumdan sonra istasyon sayfasına geçtiğinde çağrılır.
     * Yalnız geçerli istasyon yolu kabul edilir; gizli parça içeren adres yazılmaz.
     */
    static boolean kaydet(Context context, String yol) {
        String tam = IstasyonQr.tamAdres(yol);
        if (tam == null) {
            return false;
        }
        String temizYol = IstasyonQr.istasyonYoluCikar(tam);
        if (temizYol == null) {
            return false;
        }
        prefs(context)
                .edit()
                .putBoolean(K_ACIK, true)
                .putString(K_SON_YOL, temizYol)
                .apply();
        return true;
    }

    /** İptalde ya da onaylı çıkışta istasyon modunu kapatır ve kayıtlı yolu siler. */
    static void kapat(Context context) {
        prefs(context).edit().clear().commit();
    }
}
