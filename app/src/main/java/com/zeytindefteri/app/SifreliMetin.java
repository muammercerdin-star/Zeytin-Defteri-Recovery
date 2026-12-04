package com.zeytindefteri.app;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Sıra sunucusundaki şifreli metin biçimi (web/sira/yaghane/js/anahtar.js ile aynı):
 * "1." + b64url(iv(12) + şifreli + etiket(16)), AES-GCM-256, 128 bit etiket.
 * Saf JDK; android.* yok (host'ta test edilir). Çözme hatasında null döner, istisna fırlatmaz.
 */
final class SifreliMetin {

    static final String SURUM_ONEKI = "1.";
    private static final String ALFABE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    private static final int IV_BAYT = 12;
    private static final int ETIKET_BAYT = 16;
    private static final int ETIKET_BIT = 128;

    private SifreliMetin() {
    }

    /**
     * Metni 32 baytlık anahtar ve ek veriyle (AAD) çözer. Anahtar 32 bayt değilse, biçim bozuksa,
     * etiket tutmuyorsa (yanlış anahtar / başka AAD / bozuk metin) null.
     */
    static byte[] coz(byte[] anahtar, byte[] ekVeri, String metin) {
        if (anahtar == null || anahtar.length != 32 || ekVeri == null) {
            return null;
        }
        if (metin == null || !metin.startsWith(SURUM_ONEKI)) {
            return null;
        }
        byte[] birlesik = b64uCoz(metin.substring(SURUM_ONEKI.length()));
        if (birlesik == null || birlesik.length < IV_BAYT + ETIKET_BAYT + 1) {
            return null;
        }
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            GCMParameterSpec iv = new GCMParameterSpec(ETIKET_BIT, birlesik, 0, IV_BAYT);
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(anahtar, "AES"), iv);
            c.updateAAD(ekVeri);
            return c.doFinal(birlesik, IV_BAYT, birlesik.length - IV_BAYT);
        } catch (Exception e) {
            return null;
        }
    }

    /** b64url, dolgusuz (JS b64u ile aynı). */
    static String b64u(byte[] bayt) {
        StringBuilder s = new StringBuilder((bayt.length * 4 + 2) / 3);
        int acc = 0;
        int bits = 0;
        for (byte b : bayt) {
            acc = (acc << 8) | (b & 0xFF);
            bits += 8;
            while (bits >= 6) {
                bits -= 6;
                s.append(ALFABE.charAt((acc >> bits) & 63));
            }
        }
        if (bits > 0) {
            s.append(ALFABE.charAt((acc << (6 - bits)) & 63));
        }
        return s.toString();
    }

    /** b64url (dolgusuz) çözücü; minSdk 24'te java.util.Base64 olmadığı için elle. Bozuksa null. */
    static byte[] b64uCoz(String s) {
        if (s == null) {
            return null;
        }
        int n = s.length();
        if (n % 4 == 1) {
            return null;
        }
        byte[] out = new byte[n * 3 / 4];
        int acc = 0;
        int bits = 0;
        int k = 0;
        for (int i = 0; i < n; i++) {
            int v = ALFABE.indexOf(s.charAt(i));
            if (v < 0) {
                return null;
            }
            acc = (acc << 6) | v;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                out[k] = (byte) ((acc >> bits) & 0xFF);
                k++;
            }
        }
        if (k == out.length) {
            return out;
        }
        byte[] kesik = new byte[k];
        System.arraycopy(out, 0, kesik, 0, k);
        return kesik;
    }
}
