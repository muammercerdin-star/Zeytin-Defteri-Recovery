package com.zeytindefteri.app;

import org.json.JSONObject;

import java.util.regex.Pattern;

/**
 * YD2 — Üretici telefonu (Karar A1), patron tarafı: saf yardımcılar (Android API yok; JVM testinde çalışır).
 * Numara üretici kartının fabrika anahtarıyla şifreli veri nesnesindedir ({tel, tel_onay}); yalnız ikisi de geçerliyse
 * okunur (onaysız numara yok sayılır). Ekranda maskeli gösterilir: web telefonHesap.js telefonMaskele ile aynı sonuç
 * ("905321112245" → "0532 *** ** 45"). Tam numara yalnız "Ara" anında ACTION_DIAL adresine verilir (izin gerekmez).
 */
final class UreticiTelefon {
    private static final Pattern TEL = Pattern.compile("905[0-9]{9}");

    private UreticiTelefon() {
    }

    /** Saklanan biçim: "90" + 10 hane, 5 ile başlar. */
    static boolean gecerli(String tel) {
        return tel != null && TEL.matcher(tel).matches();
    }

    /** Çözülmüş nesneden numara: tel geçerli ve tel_onay pozitif tamsayı değilse null. */
    static String telOku(JSONObject n) {
        if (n == null) {
            return null;
        }
        Object tel = n.opt("tel");
        Object onay = n.opt("tel_onay");
        if (!(tel instanceof String) || !(onay instanceof Number)) {
            return null;
        }
        double onayDegeri = ((Number) onay).doubleValue();
        if (onayDegeri <= 0 || onayDegeri != Math.rint(onayDegeri)) {
            return null;
        }
        String metin = (String) tel;
        return gecerli(metin) ? metin : null;
    }

    /** "905321112245" → "0532 *** ** 45"; geçersizse "". */
    static String maskele(String tel) {
        if (!gecerli(tel)) {
            return "";
        }
        return "0" + tel.substring(2, 5) + " *** ** " + tel.substring(tel.length() - 2);
    }

    /** ACTION_DIAL adresi: "tel:+905321112245"; geçersizse null. */
    static String aramaAdresi(String tel) {
        return gecerli(tel) ? "tel:+" + tel : null;
    }
}
