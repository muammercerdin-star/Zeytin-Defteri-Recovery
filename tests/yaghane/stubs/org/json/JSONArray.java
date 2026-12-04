package org.json;

import java.lang.reflect.Array;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/** Test stub'ı: Android org.json.JSONArray davranışının bu projede kullanılan kısmı. */
public class JSONArray {
    final List<Object> list = new ArrayList<>();

    public JSONArray() {
    }

    public JSONArray(Collection<?> values) {
        if (values != null) {
            for (Object v : values) {
                list.add(JSONObject.wrap(v));
            }
        }
    }

    public JSONArray(String text) throws JSONException {
        Object value = new JSONObject.Parser(text).root();
        if (!(value instanceof JSONArray)) {
            throw new JSONException("JSONArray değil");
        }
        list.addAll(((JSONArray) value).list);
    }

    public JSONArray(Object array) throws JSONException {
        if (array == null || !array.getClass().isArray()) {
            throw new JSONException("Dizi değil");
        }
        int n = Array.getLength(array);
        for (int i = 0; i < n; i++) {
            list.add(JSONObject.wrap(Array.get(array, i)));
        }
    }

    public int length() {
        return list.size();
    }

    public JSONArray put(Object value) {
        list.add(value);
        return this;
    }

    public JSONArray put(boolean value) {
        list.add(value);
        return this;
    }

    public JSONArray put(int value) {
        list.add(value);
        return this;
    }

    public JSONArray put(long value) {
        list.add(value);
        return this;
    }

    public JSONArray put(double value) throws JSONException {
        list.add(JSONObject.checkDouble(value));
        return this;
    }

    public JSONArray put(int index, Object value) throws JSONException {
        while (list.size() <= index) {
            list.add(JSONObject.NULL);
        }
        list.set(index, value);
        return this;
    }

    public Object remove(int index) {
        if (index < 0 || index >= list.size()) {
            return null;
        }
        return list.remove(index);
    }

    public boolean isNull(int index) {
        Object v = opt(index);
        return v == null || v == JSONObject.NULL;
    }

    public Object get(int index) throws JSONException {
        if (index < 0 || index >= list.size()) {
            throw new JSONException("Dizin dışı: " + index);
        }
        Object v = list.get(index);
        if (v == null) {
            throw new JSONException("Değer yok: " + index);
        }
        return v;
    }

    public Object opt(int index) {
        return index < 0 || index >= list.size() ? null : list.get(index);
    }

    public String getString(int index) throws JSONException {
        String s = JSONObject.Convert.string(get(index));
        if (s == null) {
            throw new JSONException("Metin değil");
        }
        return s;
    }

    public String optString(int index) {
        return optString(index, "");
    }

    public String optString(int index, String fallback) {
        String s = JSONObject.Convert.string(opt(index));
        return s == null ? fallback : s;
    }

    public int getInt(int index) throws JSONException {
        Long l = JSONObject.Convert.integer(get(index));
        if (l == null) {
            throw new JSONException("Sayı değil");
        }
        return l.intValue();
    }

    public long getLong(int index) throws JSONException {
        Long l = JSONObject.Convert.integer(get(index));
        if (l == null) {
            throw new JSONException("Sayı değil");
        }
        return l;
    }

    public double getDouble(int index) throws JSONException {
        Double d = JSONObject.Convert.number(get(index));
        if (d == null) {
            throw new JSONException("Sayı değil");
        }
        return d;
    }

    public boolean getBoolean(int index) throws JSONException {
        Boolean b = JSONObject.Convert.bool(get(index));
        if (b == null) {
            throw new JSONException("Mantıksal değil");
        }
        return b;
    }

    public JSONObject getJSONObject(int index) throws JSONException {
        Object v = get(index);
        if (!(v instanceof JSONObject)) {
            throw new JSONException("Nesne değil");
        }
        return (JSONObject) v;
    }

    public JSONObject optJSONObject(int index) {
        Object v = opt(index);
        return v instanceof JSONObject ? (JSONObject) v : null;
    }

    public JSONArray getJSONArray(int index) throws JSONException {
        Object v = get(index);
        if (!(v instanceof JSONArray)) {
            throw new JSONException("Dizi değil");
        }
        return (JSONArray) v;
    }

    public JSONArray optJSONArray(int index) {
        Object v = opt(index);
        return v instanceof JSONArray ? (JSONArray) v : null;
    }

    @Override
    public String toString() {
        StringBuilder out = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) {
                out.append(',');
            }
            out.append(JSONObject.write(list.get(i)));
        }
        return out.append(']').toString();
    }
}
