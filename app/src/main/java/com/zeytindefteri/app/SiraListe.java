package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Çiftçinin gördüğü sıra listesi (saf mantık; host'ta test edilir).
 * Sunucu her satırda yalnız sıra no, durum, saat, ŞİFRELİ maske ve "sen" bilgisini verir. Maske ("Al* Özd**")
 * fişteki QR linkinin #l= parçasındaki liste anahtarıyla telefonda çözülür (AES-GCM, web'deki maskeSifrele ile aynı).
 * Anahtar yoksa ya da çözülemezse ad gösterilmez.
 */
final class SiraListe {

    static final String EK_VERI = "zeytin-sira-liste";

    /** Listenin bir satırı. maske: sunucudan gelen şifreli metin (null olabilir). */
    static final class Satir {
        final int siraNo;
        final String durum;
        final String saat;
        final String maske;
        final boolean sen;

        Satir(int siraNo, String durum, String saat, String maske, boolean sen) {
            this.siraNo = siraNo;
            this.durum = durum;
            this.saat = saat;
            this.maske = maske;
            this.sen = sen;
        }
    }

    private SiraListe() {
    }

    /** Sunucu cevabını okur; bozuksa boş liste. */
    static List<Satir> coz(String json) {
        try {
            JSONObject o = new JSONObject(json);
            JSONArray a = o.optJSONArray("liste");
            if (a == null) {
                return Collections.emptyList();
            }
            List<Satir> l = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject s = a.optJSONObject(i);
                if (s == null) {
                    continue;
                }
                int no = s.optInt("sira_no", 0);
                String durum = s.optString("durum", "");
                String saat = s.isNull("saat") ? "" : s.optString("saat", "");
                String maske = s.isNull("maske") ? null : s.optString("maske", null);
                boolean sen = s.optBoolean("sen", false);
                l.add(new Satir(no, durum, saat, maske, sen));
            }
            return l;
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }

    /** Geçerli liste anahtarı biçimi: 32 bayt, b64url (43 karakter). */
    static boolean anahtarGecerli(String b64) {
        return b64 != null && b64.matches("[A-Za-z0-9_-]{43}");
    }

    /** Şifreli maskeyi çözer ("1." + b64u(iv12 + şifreli + etiket16)). Anahtar yoksa / çözülemezse null. */
    static String maskeCoz(String anahtarB64, String sifreli) {
        if (!anahtarGecerli(anahtarB64)) {
            return null;
        }
        byte[] ekVeri = EK_VERI.getBytes(StandardCharsets.UTF_8);
        byte[] acik = SifreliMetin.coz(b64uCoz(anahtarB64), ekVeri, sifreli);
        if (acik == null) {
            return null;
        }
        String m = new String(acik, StandardCharsets.UTF_8);
        return maskeBicimi(m) ? m : null;
    }

    /** Çözülen metin gerçekten maske mi (tam ad gösterilmesin diye uygulama da denetler). */
    static boolean maskeBicimi(String m) {
        return m != null && m.matches("\\p{L}{1,2}\\*( \\p{L}{1,3}\\*\\*)?");
    }

    /** b64url (dolgusuz) çözücü; ortak yardımcıya (SifreliMetin) devreder. Bozuksa null. */
    static byte[] b64uCoz(String s) {
        return SifreliMetin.b64uCoz(s);
    }
}
