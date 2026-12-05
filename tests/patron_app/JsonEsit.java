package com.zeytindefteri.app;

import java.util.Iterator;
import java.util.Set;
import java.util.TreeSet;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Test yardımcısı: iki JSON değerini derinlemesine karşılaştırır (JS JSON.parse sonucuna denk).
 * Sayılar değerce (int / long / double fark etmez), null ile JSONObject.NULL eşit, anahtar sırası önemsiz.
 */
final class JsonEsit {

    private JsonEsit() {
    }

    static boolean esit(Object a, Object b) {
        boolean aBos = a == null || JSONObject.NULL.equals(a);
        boolean bBos = b == null || JSONObject.NULL.equals(b);
        if (aBos || bBos) {
            return aBos && bBos;
        }
        if (a instanceof Number && b instanceof Number) {
            return ((Number) a).doubleValue() == ((Number) b).doubleValue();
        }
        if (a instanceof JSONObject && b instanceof JSONObject) {
            return nesneEsit((JSONObject) a, (JSONObject) b);
        }
        if (a instanceof JSONArray && b instanceof JSONArray) {
            return diziEsit((JSONArray) a, (JSONArray) b);
        }
        return a.equals(b);
    }

    private static boolean nesneEsit(JSONObject a, JSONObject b) {
        Set<String> ka = anahtarlar(a);
        Set<String> kb = anahtarlar(b);
        if (!ka.equals(kb)) {
            return false;
        }
        for (String k : ka) {
            if (!esit(a.opt(k), b.opt(k))) {
                return false;
            }
        }
        return true;
    }

    private static boolean diziEsit(JSONArray a, JSONArray b) {
        if (a.length() != b.length()) {
            return false;
        }
        for (int i = 0; i < a.length(); i++) {
            if (!esit(a.opt(i), b.opt(i))) {
                return false;
            }
        }
        return true;
    }

    private static Set<String> anahtarlar(JSONObject o) {
        Set<String> s = new TreeSet<>();
        Iterator<String> it = o.keys();
        while (it.hasNext()) {
            s.add(it.next());
        }
        return s;
    }
}
