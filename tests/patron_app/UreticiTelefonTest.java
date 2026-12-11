package com.zeytindefteri.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/**
 * YD2: patron tarafı telefon maskesi ve okuması web ile aynı mı. Veri tests/patron_app/telefon.mjs'ten (web'in
 * gerçek telefonHesap.js + anahtar.js kodu): maske/adres tablosu ve şifreli üretici kayıtları (onaylı, telefonsuz,
 * onaysız, bozuk numara). Rastgele veri yok.
 */
public final class UreticiTelefonTest {
    private static int gecen;
    private static int toplam;

    private static void bak(boolean kosul, String ne) {
        toplam++;
        if (kosul) {
            gecen++;
            return;
        }
        System.out.println("FAIL " + ne);
    }

    private static void esit(Object beklenen, Object bulunan, String ne) {
        boolean ok = beklenen == null ? bulunan == null : beklenen.equals(bulunan);
        if (!ok) {
            System.out.println("  beklenen=" + beklenen + " bulunan=" + bulunan);
        }
        bak(ok, ne);
    }

    private static byte[] hex(String h) {
        byte[] out = new byte[h.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        }
        return out;
    }

    private static String metinYaDaNull(JSONObject o, String ad) {
        return o.isNull(ad) ? null : o.getString(ad);
    }

    public static void main(String[] args) throws Exception {
        JSONObject v = new JSONObject(new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8));
        JSONArray maskeler = v.getJSONArray("maskeler");
        for (int i = 0; i < maskeler.length(); i++) {
            JSONObject m = maskeler.getJSONObject(i);
            String tel = m.getString("tel");
            esit(m.getString("maske"), UreticiTelefon.maskele(tel), "maske JS ile aynı: '" + tel + "'");
            esit(metinYaDaNull(m, "ara"), UreticiTelefon.aramaAdresi(tel), "arama adresi JS ile aynı: '" + tel + "'");
        }
        esit("", UreticiTelefon.maskele(null), "null → boş maske");
        String kisaAd = v.getString("kisa_ad");
        byte[] anahtar = FabrikaAnahtari.veriAnahtari(hex(v.getString("sir_hex")), kisaAd);
        CariModel model = CariModel.kur(v.getJSONObject("ham_uretici").toString(), "{\"hareketler\":[]}", anahtar, kisaAd);
        bak(model != null, "model kuruldu");
        JSONArray beklenen = v.getJSONArray("beklenen");
        for (int i = 0; i < beklenen.length(); i++) {
            JSONObject b = beklenen.getJSONObject(i);
            CariModel.Uretici u = model.uretici(b.getLong("id"));
            bak(u != null && !u.cozulemedi, "üretici " + b.getLong("id") + " çözüldü");
            esit(metinYaDaNull(b, "tel"), u.tel, "üretici " + b.getLong("id") + " tel JS ile aynı");
            esit(b.getString("maske"), UreticiTelefon.maskele(u.tel), "üretici " + b.getLong("id") + " maske JS ile aynı");
        }
        CariModel anahtarsiz = CariModel.kur(v.getJSONObject("ham_uretici").toString(), "{\"hareketler\":[]}", null, kisaAd);
        CariModel.Uretici cozulmeyen = anahtarsiz.uretici(1);
        bak(cozulmeyen.cozulemedi && cozulmeyen.tel == null, "anahtarsız: kayıt çözülmez, tel null");
        JSONObject kesirli = new JSONObject().put("tel", "905321112245").put("tel_onay", 1.5);
        esit(null, UreticiTelefon.telOku(kesirli), "kesirli onay zamanı geçersiz");
        System.out.println((gecen == toplam ? "PASS " : "FAIL ") + gecen + "/" + toplam + " UreticiTelefon (YD2, JS eşliği)");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
