package org.json;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Test stub'ı: Android'in org.json.JSONObject davranışının bu projede kullanılan kısmı.
 * Ekleme sırası korunur (LinkedHashMap); get* metin/sayı arasında Android gibi dönüştürür; opt* hata atmaz.
 * Host ortamında harici org.json JAR'ı olmadığı için yalnız tests/ altında kullanılır, uygulamaya girmez.
 */
public class JSONObject {
    public static final Object NULL = new Object() {
        @Override
        public boolean equals(Object o) {
            return o == this || o == null;
        }

        @Override
        public int hashCode() {
            return 0;
        }

        @Override
        public String toString() {
            return "null";
        }
    };

    final Map<String, Object> map = new LinkedHashMap<>();

    public JSONObject() {
    }

    public JSONObject(String text) throws JSONException {
        Object value = new Parser(text).root();
        if (!(value instanceof JSONObject)) {
            throw new JSONException("JSONObject değil");
        }
        map.putAll(((JSONObject) value).map);
    }

    public JSONObject(Map<?, ?> source) {
        for (Map.Entry<?, ?> e : source.entrySet()) {
            map.put(String.valueOf(e.getKey()), wrap(e.getValue()));
        }
    }

    static Object wrap(Object o) {
        if (o == null) {
            return NULL;
        }
        if (o instanceof JSONObject || o instanceof JSONArray || o == NULL) {
            return o;
        }
        if (o instanceof Collection) {
            return new JSONArray((Collection<?>) o);
        }
        if (o.getClass().isArray()) {
            try {
                return new JSONArray(o);
            } catch (JSONException e) {
                return NULL;
            }
        }
        if (o instanceof Map) {
            return new JSONObject((Map<?, ?>) o);
        }
        if (o instanceof Number || o instanceof Boolean || o instanceof String) {
            return o;
        }
        if (o instanceof Character) {
            return String.valueOf(o);
        }
        return o.toString();
    }

    static double checkDouble(double d) throws JSONException {
        if (Double.isInfinite(d) || Double.isNaN(d)) {
            throw new JSONException("Sayı geçersiz: " + d);
        }
        return d;
    }

    public JSONObject put(String name, Object value) throws JSONException {
        if (name == null) {
            throw new JSONException("Ad boş");
        }
        if (value == null) {
            map.remove(name);
            return this;
        }
        if (value instanceof Number) {
            checkDouble(((Number) value).doubleValue());
        }
        map.put(name, value);
        return this;
    }

    public JSONObject put(String name, boolean value) throws JSONException {
        return put(name, (Object) value);
    }

    public JSONObject put(String name, int value) throws JSONException {
        return put(name, (Object) value);
    }

    public JSONObject put(String name, long value) throws JSONException {
        return put(name, (Object) value);
    }

    public JSONObject put(String name, double value) throws JSONException {
        return put(name, (Object) checkDouble(value));
    }

    public Object remove(String name) {
        return map.remove(name);
    }

    public int length() {
        return map.size();
    }

    public boolean has(String name) {
        return map.containsKey(name);
    }

    public boolean isNull(String name) {
        Object v = map.get(name);
        return v == null || v == NULL;
    }

    public Iterator<String> keys() {
        return new ArrayList<>(map.keySet()).iterator();
    }

    public JSONArray names() {
        return map.isEmpty() ? null : new JSONArray(new ArrayList<>(map.keySet()));
    }

    public Object get(String name) throws JSONException {
        Object v = map.get(name);
        if (v == null) {
            throw new JSONException("Değer yok: " + name);
        }
        return v;
    }

    public Object opt(String name) {
        return map.get(name);
    }

    public String getString(String name) throws JSONException {
        Object v = get(name);
        String s = Convert.string(v);
        if (s == null) {
            throw new JSONException(name + " metin değil");
        }
        return s;
    }

    public String optString(String name) {
        return optString(name, "");
    }

    public String optString(String name, String fallback) {
        String s = Convert.string(opt(name));
        return s == null ? fallback : s;
    }

    public boolean getBoolean(String name) throws JSONException {
        Boolean b = Convert.bool(get(name));
        if (b == null) {
            throw new JSONException(name + " mantıksal değil");
        }
        return b;
    }

    public boolean optBoolean(String name) {
        return optBoolean(name, false);
    }

    public boolean optBoolean(String name, boolean fallback) {
        Boolean b = Convert.bool(opt(name));
        return b == null ? fallback : b;
    }

    public double getDouble(String name) throws JSONException {
        Double d = Convert.number(get(name));
        if (d == null) {
            throw new JSONException(name + " sayı değil");
        }
        return d;
    }

    public double optDouble(String name) {
        Double d = Convert.number(opt(name));
        return d == null ? Double.NaN : d;
    }

    public int getInt(String name) throws JSONException {
        return (int) getLongValue(name);
    }

    public int optInt(String name) {
        return optInt(name, 0);
    }

    public int optInt(String name, int fallback) {
        Long l = Convert.integer(opt(name));
        return l == null ? fallback : l.intValue();
    }

    public long getLong(String name) throws JSONException {
        return getLongValue(name);
    }

    private long getLongValue(String name) throws JSONException {
        Long l = Convert.integer(get(name));
        if (l == null) {
            throw new JSONException(name + " sayı değil");
        }
        return l;
    }

    public long optLong(String name) {
        return optLong(name, 0L);
    }

    public long optLong(String name, long fallback) {
        Long l = Convert.integer(opt(name));
        return l == null ? fallback : l;
    }

    public JSONObject getJSONObject(String name) throws JSONException {
        Object v = get(name);
        if (!(v instanceof JSONObject)) {
            throw new JSONException(name + " nesne değil");
        }
        return (JSONObject) v;
    }

    public JSONObject optJSONObject(String name) {
        Object v = opt(name);
        return v instanceof JSONObject ? (JSONObject) v : null;
    }

    public JSONArray getJSONArray(String name) throws JSONException {
        Object v = get(name);
        if (!(v instanceof JSONArray)) {
            throw new JSONException(name + " dizi değil");
        }
        return (JSONArray) v;
    }

    public JSONArray optJSONArray(String name) {
        Object v = opt(name);
        return v instanceof JSONArray ? (JSONArray) v : null;
    }

    public static String quote(String data) {
        if (data == null) {
            return "\"\"";
        }
        StringBuilder out = new StringBuilder("\"");
        for (int i = 0; i < data.length(); i++) {
            char c = data.charAt(i);
            if (c == '"' || c == '\\' || c == '/') {
                out.append('\\').append(c);
            } else if (c == '\n') {
                out.append("\\n");
            } else if (c == '\r') {
                out.append("\\r");
            } else if (c == '\t') {
                out.append("\\t");
            } else if (c == '\b') {
                out.append("\\b");
            } else if (c == '\f') {
                out.append("\\f");
            } else if (c < 0x20) {
                out.append(String.format("\\u%04x", (int) c));
            } else {
                out.append(c);
            }
        }
        return out.append('"').toString();
    }

    public static String numberToString(Number n) {
        double d = n.doubleValue();
        if (n instanceof Double || n instanceof Float) {
            if (d == (long) d) {
                return Long.toString((long) d);
            }
            return Double.toString(d);
        }
        return n.toString();
    }

    static String write(Object v) {
        if (v == null || v == NULL) {
            return "null";
        }
        if (v instanceof String) {
            return quote((String) v);
        }
        if (v instanceof Number) {
            return numberToString((Number) v);
        }
        return v.toString();
    }

    @Override
    public String toString() {
        StringBuilder out = new StringBuilder("{");
        for (Map.Entry<String, Object> e : map.entrySet()) {
            if (out.length() > 1) {
                out.append(',');
            }
            out.append(quote(e.getKey())).append(':').append(write(e.getValue()));
        }
        return out.append('}').toString();
    }

    /** Android org.json'daki gevşek tür dönüşümleri. */
    static final class Convert {
        private Convert() {
        }

        static String string(Object v) {
            if (v == null) {
                return null;
            }
            if (v instanceof String) {
                return (String) v;
            }
            if (v instanceof Number) {
                return numberToString((Number) v);
            }
            return String.valueOf(v);
        }

        static Boolean bool(Object v) {
            if (v instanceof Boolean) {
                return (Boolean) v;
            }
            if (v instanceof String) {
                String s = (String) v;
                if ("true".equalsIgnoreCase(s)) {
                    return true;
                }
                if ("false".equalsIgnoreCase(s)) {
                    return false;
                }
            }
            return null;
        }

        static Double number(Object v) {
            if (v instanceof Number) {
                return ((Number) v).doubleValue();
            }
            if (v instanceof String) {
                try {
                    return Double.valueOf((String) v);
                } catch (NumberFormatException e) {
                    return null;
                }
            }
            return null;
        }

        static Long integer(Object v) {
            if (v instanceof Number) {
                return ((Number) v).longValue();
            }
            Double d = number(v);
            return d == null ? null : (long) d.doubleValue();
        }
    }

    /** Küçük, katı JSON ayrıştırıcı (Android JSONTokener gibi tam sayıyı Integer/Long, kesirliyi Double okur). */
    static final class Parser {
        private final String s;
        private int at;

        Parser(String text) throws JSONException {
            if (text == null) {
                throw new JSONException("Metin yok");
            }
            s = text;
        }

        Object root() throws JSONException {
            Object v = value();
            space();
            if (at != s.length()) {
                throw new JSONException("Fazladan karakter");
            }
            return v;
        }

        private void space() {
            while (at < s.length() && Character.isWhitespace(s.charAt(at))) {
                at++;
            }
        }

        private char next() throws JSONException {
            if (at >= s.length()) {
                throw new JSONException("Beklenmeyen son");
            }
            return s.charAt(at++);
        }

        private void expect(char c) throws JSONException {
            space();
            if (next() != c) {
                throw new JSONException("Beklenen: " + c);
            }
        }

        Object value() throws JSONException {
            space();
            char c = next();
            if (c == '{') {
                return object();
            }
            if (c == '[') {
                return array();
            }
            if (c == '"') {
                return string();
            }
            at--;
            return literal();
        }

        private JSONObject object() throws JSONException {
            JSONObject o = new JSONObject();
            space();
            if (at < s.length() && s.charAt(at) == '}') {
                at++;
                return o;
            }
            while (true) {
                space();
                if (next() != '"') {
                    throw new JSONException("Anahtar metin olmalı");
                }
                String key = string();
                expect(':');
                o.map.put(key, value());
                space();
                char c = next();
                if (c == '}') {
                    return o;
                }
                if (c != ',') {
                    throw new JSONException("Virgül bekleniyordu");
                }
            }
        }

        private JSONArray array() throws JSONException {
            JSONArray a = new JSONArray();
            space();
            if (at < s.length() && s.charAt(at) == ']') {
                at++;
                return a;
            }
            while (true) {
                a.list.add(value());
                space();
                char c = next();
                if (c == ']') {
                    return a;
                }
                if (c != ',') {
                    throw new JSONException("Virgül bekleniyordu");
                }
            }
        }

        private String string() throws JSONException {
            StringBuilder out = new StringBuilder();
            while (true) {
                char c = next();
                if (c == '"') {
                    return out.toString();
                }
                if (c != '\\') {
                    out.append(c);
                    continue;
                }
                char e = next();
                if (e == 'n') {
                    out.append('\n');
                } else if (e == 't') {
                    out.append('\t');
                } else if (e == 'r') {
                    out.append('\r');
                } else if (e == 'b') {
                    out.append('\b');
                } else if (e == 'f') {
                    out.append('\f');
                } else if (e == 'u') {
                    if (at + 4 > s.length()) {
                        throw new JSONException("Kaçış yarım");
                    }
                    out.append((char) Integer.parseInt(s.substring(at, at + 4), 16));
                    at += 4;
                } else {
                    out.append(e);
                }
            }
        }

        private Object literal() throws JSONException {
            int start = at;
            while (at < s.length() && ",:]}/\\\"[{;=# \t\n\r".indexOf(s.charAt(at)) < 0) {
                at++;
            }
            String word = s.substring(start, at);
            if (word.isEmpty()) {
                throw new JSONException("Değer bekleniyordu");
            }
            if ("null".equals(word)) {
                return NULL;
            }
            if ("true".equals(word)) {
                return Boolean.TRUE;
            }
            if ("false".equals(word)) {
                return Boolean.FALSE;
            }
            try {
                if (word.contains(".") || word.contains("e") || word.contains("E")) {
                    return Double.valueOf(word);
                }
                long l = Long.parseLong(word);
                if (l <= Integer.MAX_VALUE && l >= Integer.MIN_VALUE) {
                    return (int) l;
                }
                return l;
            } catch (NumberFormatException e) {
                throw new JSONException("Geçersiz değer: " + word);
            }
        }
    }
}
