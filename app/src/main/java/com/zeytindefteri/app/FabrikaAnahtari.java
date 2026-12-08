package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Fabrika anahtarı (web/sira/yaghane/js/anahtar.js'nin Java karşılığı; ortak test vektörleriyle sınanır).
 * Fabrika sırrı 20 baytlık rastgele bir değerdir; elle yazılan "fabrika parolası" 32 harf + 1 denetim harfidir.
 * HKDF-SHA256 (tuz "zeytin-sira") ile amaç başına ayrı anahtar türetilir; isimler AES-GCM-256 ile şifrelidir.
 * Saf JDK; android.* yok. Hiçbir şey loglanmaz.
 */
final class FabrikaAnahtari {

    static final int SIR_BAYT = 20;
    static final String ALFABE = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    private static final int GOVDE_HARF = 32;
    static final int PAROLA_UZUNLUK = GOVDE_HARF + 1;
    private static final byte[] TUZ = "zeytin-sira".getBytes(StandardCharsets.UTF_8);

    private FabrikaAnahtari() {
    }

    /**
     * Yazılan parolayı okur (JS parolaOku ile birebir): boşluk ve tire atılır, büyük harfe çevrilir,
     * O→0, I→1, L→1 düzeltilir; 33 karakter ve doğru denetim harfi gerekir. Yanlışsa null.
     */
    static byte[] parolaOku(String yazilan) {
        if (yazilan == null) {
            return null;
        }
        String temiz = temizle(yazilan);
        if (temiz.length() != GOVDE_HARF + 1) {
            return null;
        }
        for (int i = 0; i < temiz.length(); i++) {
            if (ALFABE.indexOf(temiz.charAt(i)) < 0) {
                return null;
            }
        }
        String govde = temiz.substring(0, GOVDE_HARF);
        if (denetimHarfi(govde) != temiz.charAt(GOVDE_HARF)) {
            return null;
        }
        byte[] out = new byte[SIR_BAYT];
        int acc = 0;
        int bits = 0;
        int n = 0;
        for (int i = 0; i < govde.length(); i++) {
            acc = (acc << 5) | ALFABE.indexOf(govde.charAt(i));
            bits += 5;
            if (bits >= 8) {
                bits -= 8;
                out[n] = (byte) ((acc >>> bits) & 0xFF);
                n++;
            }
        }
        return out;
    }

    /** Sırdan parola yazar (JS parolaYaz ile aynı): 4'lü gruplar, tireyle ayrılmış. */
    static String parolaYaz(byte[] sir) {
        StringBuilder govde = new StringBuilder();
        int acc = 0;
        int bits = 0;
        for (byte b : sir) {
            acc = (acc << 8) | (b & 0xFF);
            bits += 8;
            while (bits >= 5) {
                bits -= 5;
                govde.append(ALFABE.charAt((acc >>> bits) & 31));
            }
        }
        if (bits > 0) {
            govde.append(ALFABE.charAt((acc << (5 - bits)) & 31));
        }
        String tam = govde.toString() + denetimHarfi(govde.toString());
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < tam.length(); i += 4) {
            if (i > 0) {
                out.append('-');
            }
            out.append(tam, i, Math.min(tam.length(), i + 4));
        }
        return out.toString();
    }

    /** Yazılan metindeki boşluk ve tire dışı karakter sayısı (canlı sayaç için). */
    static int temizUzunluk(String yazilan) {
        if (yazilan == null) {
            return 0;
        }
        return temizle(yazilan).length();
    }

    /**
     * Web panelinin "#anahtar=..." QR bağlantısından ya da düz parola metninden geçerli parolayı ayıklar.
     * Geçerliyse 4'lü tireli biçimde (XXXX-...) döner; geçersizse null.
     */
    static String qrParolaAyikla(String ham) {
        if (ham == null) {
            return null;
        }
        String aday = ham.trim();
        if (aday.isEmpty()) {
            return null;
        }
        String kucuk = aday.toLowerCase(Locale.ROOT);
        int konum = kucuk.indexOf("#anahtar=");
        if (konum >= 0) {
            aday = aday.substring(konum + 9);
        } else {
            int ek = kucuk.indexOf("&anahtar=");
            if (ek >= 0) {
                aday = aday.substring(ek + 9);
            } else {
                int soru = kucuk.indexOf("?anahtar=");
                if (soru >= 0) {
                    aday = aday.substring(soru + 9);
                }
            }
        }
        int bitis = aday.indexOf('&');
        if (bitis >= 0) {
            aday = aday.substring(0, bitis);
        }
        int diyez = aday.indexOf('#');
        if (diyez >= 0) {
            aday = aday.substring(0, diyez);
        }
        byte[] sir = parolaOku(aday);
        if (sir == null) {
            return null;
        }
        try {
            return parolaYaz(sir);
        } finally {
            Arrays.fill(sir, (byte) 0);
        }
    }

    /** Sunucudaki parmak izi (anahtar_izi): HKDF(info "zeytin-sira/iz/"+kisaAd, 64 bit) → b64url. */
    static String iz(byte[] sir, String kisaAd) {
        byte[] ham = hkdf(sir, "zeytin-sira/iz/" + kisaAd, 8);
        return SifreliMetin.b64u(ham);
    }

    /** İsimleri çözen 256 bit AES anahtarı: HKDF(info "zeytin-sira/ad/"+kisaAd). */
    static byte[] adAnahtari(byte[] sir, String kisaAd) {
        return hkdf(sir, "zeytin-sira/ad/" + kisaAd, 32);
    }

    /**
     * Şifreli adı çözer. AAD = "zeytin-sira|"+kisaAd. Anahtar yanlışsa, başka fabrikanın metniyse
     * ya da metin bozuksa null.
     */
    static String adCoz(byte[] anahtar, String kisaAd, String metin) {
        if (kisaAd == null) {
            return null;
        }
        byte[] ekVeri = ("zeytin-sira|" + kisaAd).getBytes(StandardCharsets.UTF_8);
        byte[] acik = SifreliMetin.coz(anahtar, ekVeri, metin);
        if (acik == null) {
            return null;
        }
        String ad = new String(acik, StandardCharsets.UTF_8);
        Arrays.fill(acik, (byte) 0);
        return ad;
    }

    // ------------------------------------------------------------------ kasa / cari / üretici kayıtları (T3a/T3b)
    // web/sira/yaghane/js/anahtar.js (veriAnahtari, kayitCoz) ile birebir; ortak vektör tests/sira_web/veri-vektorleri.json.
    // Ad anahtarıyla karışmaz: ayrı HKDF info ("zeytin-sira/veri/…") ve ayrı ek veri (AAD satırın tablosunu ve op_id'sini
    // taşır; şifreli metin başka tabloya ya da başka satıra taşınırsa çözülmez).

    /** Kayıt şifresinin ek veri öneki (JS VERI_EK_VERI). */
    static final String VERI_EK_VERI = "zeytin-sira-veri";

    /** Kasa / cari / üretici anahtarı: HKDF-SHA256(sır, tuz "zeytin-sira", info "zeytin-sira/veri/" + kısa ad), 256 bit. */
    static byte[] veriAnahtari(byte[] sir, String kisaAd) {
        return hkdf(sir, "zeytin-sira/veri/" + kisaAd, 32);
    }

    /**
     * Şifreli kaydı çözer; içerik bir JSON nesnesi olmalı. AAD = "zeytin-sira-veri|" + kısa ad + "|" + tablo + "|" + op_id.
     * Yanlış anahtar, tablo, op_id ya da fabrika; bozuk metin; nesne olmayan JSON → null. İstisna fırlatmaz.
     */
    static JSONObject kayitCoz(byte[] anahtar, String kisaAd, String tablo, String opId, String metin) {
        if (anahtar == null || kisaAd == null || tablo == null || opId == null) {
            return null;
        }
        String aad = VERI_EK_VERI + "|" + kisaAd + "|" + tablo + "|" + opId;
        byte[] acik = SifreliMetin.coz(anahtar, aad.getBytes(StandardCharsets.UTF_8), metin);
        if (acik == null) {
            return null;
        }
        String json = new String(acik, StandardCharsets.UTF_8);
        Arrays.fill(acik, (byte) 0);
        String kirpik = json.trim();
        if (!kirpik.startsWith("{")) {
            return null;
        }
        try {
            return new JSONObject(kirpik);
        } catch (Exception e) {
            return null;
        }
    }

    /** Parola kutusu için: girilen parola bu fabrikanın mı? (iz eşleşmesi, sabit zamanlı karşılaştırma). */
    static boolean izTutar(byte[] sir, String kisaAd, String sunucuIzi) {
        if (sir == null || kisaAd == null || sunucuIzi == null || sunucuIzi.isEmpty()) {
            return false;
        }
        byte[] beklenen = iz(sir, kisaAd).getBytes(StandardCharsets.UTF_8);
        byte[] gelen = sunucuIzi.getBytes(StandardCharsets.UTF_8);
        return java.security.MessageDigest.isEqual(beklenen, gelen);
    }

    private static byte[] hkdf(byte[] sir, String bilgi, int bayt) {
        if (sir == null || sir.length != SIR_BAYT) {
            throw new IllegalArgumentException("GECERSIZ_SIR");
        }
        byte[] info = bilgi.getBytes(StandardCharsets.UTF_8);
        return TezgahWebCrypto.hkdf(TUZ, sir, info, bayt);
    }

    /** JS: toUpperCase, /[\s-]/g sil, O→0, I→1, L→1. */
    private static String temizle(String yazilan) {
        String buyuk = yazilan.toUpperCase(Locale.ROOT);
        StringBuilder s = new StringBuilder(buyuk.length());
        for (int i = 0; i < buyuk.length(); i++) {
            char c = buyuk.charAt(i);
            if (c == '-' || bosluk(c)) {
                continue;
            }
            if (c == 'O') {
                c = '0';
            } else if (c == 'I' || c == 'L') {
                c = '1';
            }
            s.append(c);
        }
        return s.toString();
    }

    /** JS \s: Unicode boşlukları + satır sonları + BOM. */
    private static boolean bosluk(char c) {
        return Character.isWhitespace(c) || Character.isSpaceChar(c) || c == '﻿';
    }

    /** Tek ağırlıklar (2i+1) mod 32: tek harf hatası her zaman yakalanır. */
    private static char denetimHarfi(String govde) {
        int t = 0;
        for (int i = 0; i < govde.length(); i++) {
            t = (t + (2 * i + 1) * ALFABE.indexOf(govde.charAt(i))) % 32;
        }
        return ALFABE.charAt(t);
    }
}
