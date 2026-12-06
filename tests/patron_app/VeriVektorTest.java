package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * T3b: kasa / cari / üretici kayıt şifresi, web testinin kaynağı olan tests/sira_web/veri-vektorleri.json ile.
 * Dosya KOPYALANMAZ; yolu argümanla verilir. Her "vakalar" satırı aynı nesneye çözülmeli (Türkçe karakterler dahil),
 * her "red" satırı null dönmeli. Kullanım: VeriVektorTest <veri-vektorleri.json>
 */
public final class VeriVektorTest {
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

    private static byte[] hex(String h) {
        byte[] out = new byte[h.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        }
        return out;
    }

    private static String hexYaz(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) {
            s.append(String.format("%02x", x & 0xFF));
        }
        return s.toString();
    }

    /** Yalnız test: sabit IV ile JS kayitSifrele'nin aynısı (uygulamada şifreleme yok; patron telefonu yazmaz). */
    private static String sifrele(byte[] anahtar, String kisaAd, String tablo, String op, String duz) throws Exception {
        byte[] iv = new byte[12];
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.ENCRYPT_MODE, new javax.crypto.spec.SecretKeySpec(anahtar, "AES"), new javax.crypto.spec.GCMParameterSpec(128, iv));
        c.updateAAD((FabrikaAnahtari.VERI_EK_VERI + "|" + kisaAd + "|" + tablo + "|" + op).getBytes(StandardCharsets.UTF_8));
        byte[] ct = c.doFinal(duz.getBytes(StandardCharsets.UTF_8));
        byte[] birlesik = new byte[iv.length + ct.length];
        System.arraycopy(iv, 0, birlesik, 0, iv.length);
        System.arraycopy(ct, 0, birlesik, iv.length, ct.length);
        return "1." + SifreliMetin.b64u(birlesik);
    }

    public static void main(String[] args) throws Exception {
        String metin = new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8);
        JSONObject v = new JSONObject(metin);
        byte[] sir = hex(v.getString("sir_hex"));
        String kisaAd = v.getString("kisa_ad");
        byte[] anahtar = FabrikaAnahtari.veriAnahtari(sir, kisaAd);
        bak(hexYaz(anahtar).equals(v.getString("anahtar_hex")), "veri anahtarı JS ile aynı (HKDF info zeytin-sira/veri/)");
        bak(!hexYaz(anahtar).equals(hexYaz(FabrikaAnahtari.adAnahtari(sir, kisaAd))), "veri anahtarı ad anahtarından ayrı");

        JSONArray vakalar = v.getJSONArray("vakalar");
        bak(vakalar.length() >= 4, "en az 4 vaka (üretici, sıkım, tahsilat, düzeltme)");
        for (int i = 0; i < vakalar.length(); i++) {
            JSONObject x = vakalar.getJSONObject(i);
            String tablo = x.getString("tablo");
            String op = x.getString("op_id");
            String ad = tablo + "/" + op;
            JSONObject cozulen = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, tablo, op, x.getString("beklenen"));
            bak(cozulen != null, ad + ": çözüldü");
            bak(cozulen != null && JsonEsit.esit(cozulen, x.getJSONObject("nesne")), ad + ": aynı nesne");
            bak(cozulen != null && JsonEsit.esit(cozulen, new JSONObject(x.getString("duz_metin"))), ad + ": düz metinle aynı");
            bak(x.getString("aad").equals(FabrikaAnahtari.VERI_EK_VERI + "|" + kisaAd + "|" + tablo + "|" + op), ad + ": AAD biçimi");
            // Ad anahtarıyla çözülmez (amaç ayrımı).
            byte[] adAnahtari = FabrikaAnahtari.adAnahtari(sir, kisaAd);
            bak(FabrikaAnahtari.kayitCoz(adAnahtari, kisaAd, tablo, op, x.getString("beklenen")) == null, ad + ": ad anahtarıyla çözülmez");
            bak(FabrikaAnahtari.adCoz(anahtar, kisaAd, x.getString("beklenen")) == null, ad + ": adCoz ile çözülmez");
        }
        // Türkçe karakterler birebir.
        JSONObject u = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", "op-uretici-0001", vakalar.getJSONObject(0).getString("beklenen"));
        bak(u != null && "Hasan Çelik".equals(u.optString("ad")) && "Yukarıköy".equals(u.optString("koy")), "Türkçe ad ve köy");
        JSONObject d = null;
        JSONObject s = null;
        for (int i = 0; i < vakalar.length(); i++) {
            JSONObject x = vakalar.getJSONObject(i);
            JSONObject c = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, x.getString("tablo"), x.getString("op_id"), x.getString("beklenen"));
            if (c != null && "DUZELTME".equals(c.optString("tur"))) {
                d = c;
            }
            if (c != null && "SIKIM".equals(c.optString("tur"))) {
                s = c;
            }
        }
        bak(s != null && s.optLong("tutar_kurus", -1) == 425000L && s.isNull("sekil"), "sıkım: kuruş tamsayı, şekil null");
        bak(d != null && "yanlış kişi".equals(d.optString("sebep")), "düzeltme: sebep Türkçe");

        JSONArray red = v.getJSONArray("red");
        bak(red.length() >= 5, "en az 5 red vakası");
        for (int i = 0; i < red.length(); i++) {
            JSONObject x = red.getJSONObject(i);
            byte[] a = FabrikaAnahtari.veriAnahtari(hex(x.getString("sir_hex")), x.getString("kisa_ad"));
            JSONObject c = FabrikaAnahtari.kayitCoz(a, x.getString("kisa_ad"), x.getString("tablo"), x.getString("op_id"), x.getString("metin"));
            bak(c == null, "red: " + x.getString("neden"));
        }
        String ilk = vakalar.getJSONObject(0).getString("beklenen");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", "op-uretici-0001", null) == null, "null metin → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", "op-uretici-0001", "") == null, "boş metin → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", "op-uretici-0001", "2" + ilk.substring(1)) == null, "başka sürüm öneki → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", "op-uretici-0001", "1.@@@") == null, "bozuk b64 → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", "op-uretici-0001", ilk.substring(0, 30)) == null, "kesik metin → null");
        bak(FabrikaAnahtari.kayitCoz(null, kisaAd, "uretici", "op-uretici-0001", ilk) == null, "anahtar yok → null");
        bak(FabrikaAnahtari.kayitCoz(new byte[16], kisaAd, "uretici", "op-uretici-0001", ilk) == null, "16 baytlık anahtar → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, null, "uretici", "op-uretici-0001", ilk) == null, "kısa ad yok → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, null, "op-uretici-0001", ilk) == null, "tablo yok → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "uretici", null, ilk) == null, "op_id yok → null");

        // Nesne olmayan içerik (JS: dizi / null / sayı) → null; nesne → nesne.
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "cari_hareket", "op-x", sifrele(anahtar, kisaAd, "cari_hareket", "op-x", "[1,2]")) == null, "dizi içerik → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "cari_hareket", "op-x", sifrele(anahtar, kisaAd, "cari_hareket", "op-x", "null")) == null, "null içerik → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "cari_hareket", "op-x", sifrele(anahtar, kisaAd, "cari_hareket", "op-x", "42")) == null, "sayı içerik → null");
        bak(FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "cari_hareket", "op-x", sifrele(anahtar, kisaAd, "cari_hareket", "op-x", "{bozuk")) == null, "bozuk JSON → null");
        JSONObject n = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "cari_hareket", "op-x", sifrele(anahtar, kisaAd, "cari_hareket", "op-x", "{\"tur\":\"TENEKE\",\"tutar_kurus\":110000}"));
        bak(n != null && n.optLong("tutar_kurus", 0) == 110000L, "Java'da şifrelenen nesne çözülür");

        // T4b: kasa_hareket ve gun_kapanis vektör alanları.
        JSONObject kasaMasraf = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "kasa_hareket", "op-kasa-masraf-0001", vakalar.getJSONObject(4).getString("beklenen"));
        bak(kasaMasraf != null && "C".equals(kasaMasraf.optString("yon")) && kasaMasraf.optLong("tutar_kurus", -1) == 180000L && "jeneratör".equals(kasaMasraf.optString("aciklama")), "kasa masraf vektörü");
        JSONObject kasaIptal = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "kasa_hareket", "op-kasa-masraf-0002", vakalar.getJSONObject(7).getString("beklenen"));
        bak(kasaIptal != null && "yanlış girildi".equals(kasaIptal.optString("iptal_sebep")), "kasa iptal sebebi Türkçe");
        JSONObject gunKapanis = FabrikaAnahtari.kayitCoz(anahtar, kisaAd, "gun_kapanis", "kapanis|2026-12-05", vakalar.getJSONObject(8).getString("beklenen"));
        bak(gunKapanis != null && gunKapanis.optLong("fark_kurus", 0) == -5000L && !gunKapanis.optBoolean("acilis", true) && gunKapanis.optString("not").contains("bozuk para"), "gün sonu kapanış vektörü");

        System.out.println((gecen == toplam ? "PASS " : "FAIL ") + gecen + "/" + toplam + " VeriVektor (tests/sira_web/veri-vektorleri.json)");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
