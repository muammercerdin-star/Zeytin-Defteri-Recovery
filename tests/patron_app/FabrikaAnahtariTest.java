package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ortak vektör testi: tests/patron_app/vektor.mjs'nin web/sira/yaghane/js/anahtar.js ile ürettiği değerleri
 * Java (FabrikaAnahtari) aynen bulmalı. Kullanım: FabrikaAnahtariTest <vektör.json>
 */
public final class FabrikaAnahtariTest {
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

    public static void main(String[] args) throws Exception {
        String metin = new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8);
        JSONObject v = new JSONObject(metin);
        byte[] sir = hex(v.getString("sir_hex"));
        byte[] baskaSir = hex(v.getString("baska_sir_hex"));
        String kisaAd = v.getString("kisa_ad");
        String baskaKisaAd = v.getString("baska_kisa_ad");

        // parolaOku / parolaYaz: JS ile aynı sır ve aynı parola.
        String parola = v.getString("parola");
        bak(Arrays.equals(FabrikaAnahtari.parolaOku(parola), sir), "JS parolası → aynı sır");
        bak(parola.equals(FabrikaAnahtari.parolaYaz(sir)), "parolaYaz JS ile aynı");
        bak(Arrays.equals(FabrikaAnahtari.parolaOku(v.getString("parola_baska_sir")), baskaSir), "ikinci JS parolası → ikinci sır");
        String elle = v.getString("elle_yazim");
        bak(Arrays.equals(FabrikaAnahtari.parolaOku(elle), sir), "küçük harf, boşluk, O/L yazımı okunur");
        bak(v.getString("elle_yazim_js_hex").equals(v.getString("sir_hex")), "JS de elle yazımı aynı sıra okur");
        bak(FabrikaAnahtari.parolaOku(v.getString("tek_harf_yanlis")) == null, "tek harf yanlış parola → null");
        bak(v.isNull("tek_harf_yanlis_js"), "JS de tek harf yanlışı reddeder");
        bak(FabrikaAnahtari.parolaOku(parola.substring(0, parola.length() - 1)) == null, "eksik harf → null");
        bak(FabrikaAnahtari.parolaOku(parola + "0") == null, "fazla harf → null");
        bak(FabrikaAnahtari.parolaOku("U" + parola.substring(1)) == null, "alfabe dışı harf (U) → null");
        bak(FabrikaAnahtari.parolaOku("") == null, "boş → null");
        bak(FabrikaAnahtari.parolaOku(null) == null, "null → null");
        bak(Arrays.equals(FabrikaAnahtari.parolaOku("  " + parola + "\n"), sir), "baştaki/sondaki boşluk atılır");
        bak(Arrays.equals(FabrikaAnahtari.parolaOku(parola.replace("-", " ")), sir), "bölünmez boşluk da atılır (JS \\s)");
        String tiresiz = parola.replace("-", "");
        bak(FabrikaAnahtari.temizUzunluk(parola) == FabrikaAnahtari.PAROLA_UZUNLUK, "temizUzunluk: tireler sayılmaz (33)");
        bak(FabrikaAnahtari.temizUzunluk("  ab-cd ") == 4, "temizUzunluk: boşluk ve tire atılır");
        bak(FabrikaAnahtari.temizUzunluk(null) == 0, "temizUzunluk: null → 0");
        String qrUrl = "https://sira.zeytindefteri.tr/yaghane/#anahtar=" + tiresiz;
        bak(parola.equals(FabrikaAnahtari.qrParolaAyikla(qrUrl)), "qrParolaAyikla: #anahtar= URL");
        bak(parola.equals(FabrikaAnahtari.qrParolaAyikla("https://sira.zeytindefteri.tr/yaghane/#foo=1&anahtar=" + tiresiz + "&x=2")),
                "qrParolaAyikla: &anahtar= ve ek parametre");
        bak(parola.equals(FabrikaAnahtari.qrParolaAyikla(parola)), "qrParolaAyikla: düz tireli parola");
        bak(FabrikaAnahtari.qrParolaAyikla("https://sira.zeytindefteri.tr/#l=abc123") == null, "qrParolaAyikla: sıra QR reddedilir");
        bak(FabrikaAnahtari.qrParolaAyikla("https://sira.zeytindefteri.tr/yaghane/#anahtar=" + v.getString("tek_harf_yanlis")) == null,
                "qrParolaAyikla: hatalı denetim harfi reddedilir");
        tekHarfTaramasi(parola);
        java.util.Locale onceki = java.util.Locale.getDefault();
        java.util.Locale.setDefault(new java.util.Locale("tr", "TR"));
        try {
            String kucuk = parola.toLowerCase(java.util.Locale.ROOT).replace("1", "i");
            bak(Arrays.equals(FabrikaAnahtari.parolaOku(kucuk), sir), "telefon dili Türkçe: küçük 'i' yine 1 okunur (İ değil)");
            bak(v.getString("iz").equals(FabrikaAnahtari.iz(sir, kisaAd)), "telefon dili Türkçe: iz aynı");
            bak("1.250 kg".equals(KokpitModel.kg(1250)), "telefon dili Türkçe: biçim aynı");
        } finally {
            java.util.Locale.setDefault(onceki);
        }

        // iz: JS ile birebir.
        bak(v.getString("iz").equals(FabrikaAnahtari.iz(sir, kisaAd)), "iz JS ile aynı");
        bak(v.getString("iz").length() == 11, "iz 11 karakter (64 bit, dolgusuz)");
        bak(v.getString("iz_baska_kisa_ad").equals(FabrikaAnahtari.iz(sir, baskaKisaAd)), "başka kısa adın izi JS ile aynı");
        bak(v.getString("iz_baska_sir").equals(FabrikaAnahtari.iz(baskaSir, kisaAd)), "başka sırrın izi JS ile aynı");
        bak(FabrikaAnahtari.izTutar(sir, kisaAd, v.getString("iz")), "izTutar: doğru parola");
        bak(!FabrikaAnahtari.izTutar(baskaSir, kisaAd, v.getString("iz")), "izTutar: başka fabrikanın parolası");
        bak(!FabrikaAnahtari.izTutar(sir, kisaAd, null), "izTutar: sunucu izi yok");
        bak(!FabrikaAnahtari.izTutar(null, kisaAd, v.getString("iz")), "izTutar: sır yok");

        // adCoz: JS'in şifrelediği adlar Java'da aynı çıkar.
        byte[] anahtar = FabrikaAnahtari.adAnahtari(sir, kisaAd);
        bak(anahtar.length == 32, "ad anahtarı 256 bit");
        JSONArray adlar = v.getJSONArray("adlar");
        for (int i = 0; i < adlar.length(); i++) {
            JSONObject a = adlar.getJSONObject(i);
            String beklenen = a.getString("ad");
            String sifreli = a.getString("metin");
            bak(beklenen.equals(FabrikaAnahtari.adCoz(anahtar, kisaAd, sifreli)), "adCoz JS ile aynı: #" + i);
            bak(FabrikaAnahtari.adCoz(anahtar, baskaKisaAd, sifreli) == null, "başka kısaAd (AAD) → null: #" + i);
            byte[] yanlis = FabrikaAnahtari.adAnahtari(baskaSir, kisaAd);
            bak(FabrikaAnahtari.adCoz(yanlis, kisaAd, sifreli) == null, "yanlış anahtar → null: #" + i);
            bak(FabrikaAnahtari.adCoz(anahtar, kisaAd, bozuk(sifreli)) == null, "bozuk metin → null: #" + i);
        }
        bak(adlar.getJSONObject(1).getString("ad").equals("Şükrü Çağlar İğdeli"), "Türkçe karakterli ad vektörde");
        bak(adlar.getJSONObject(5).getString("ad").getBytes(StandardCharsets.UTF_8).length <= 80, "uzun ad 80 bayta kesilmiş");
        String baskaFabrika = v.getString("baska_fabrika_metni");
        bak(FabrikaAnahtari.adCoz(anahtar, kisaAd, baskaFabrika) == null, "başka fabrikanın metni bu anahtarla çözülmez");
        bak(FabrikaAnahtari.adCoz(anahtar, kisaAd, null) == null, "null metin → null");
        bak(FabrikaAnahtari.adCoz(anahtar, kisaAd, "2.abc") == null, "bilinmeyen sürüm → null");
        bak(FabrikaAnahtari.adCoz(anahtar, kisaAd, "1.") == null, "boş gövde → null");
        bak(FabrikaAnahtari.adCoz(null, kisaAd, adlar.getJSONObject(0).getString("metin")) == null, "anahtar yok → null");
        bak(FabrikaAnahtari.adCoz(new byte[16], kisaAd, adlar.getJSONObject(0).getString("metin")) == null, "16 baytlık anahtar → null");
        boolean firlatti = false;
        try {
            FabrikaAnahtari.iz(new byte[19], kisaAd);
        } catch (IllegalArgumentException e) {
            firlatti = true;
        }
        bak(firlatti, "20 bayt olmayan sır reddedilir");

        // b64u gidiş-dönüş.
        byte[] rasgele = new byte[37];
        for (int i = 0; i < rasgele.length; i++) {
            rasgele[i] = (byte) (i * 37 + 11);
        }
        bak(Arrays.equals(SifreliMetin.b64uCoz(SifreliMetin.b64u(rasgele)), rasgele), "b64u gidiş-dönüş");
        bak(SifreliMetin.b64uCoz("a") == null, "b64u: tek artık karakter → null");
        bak(SifreliMetin.b64uCoz("ab+c") == null, "b64u: standart base64 karakteri → null");

        System.out.println("PASS " + gecen + "/" + toplam + " FabrikaAnahtari (JS vektörleriyle)");
        if (gecen != toplam) {
            System.exit(1);
        }
    }

    /** Her konumda tek bir harf değiştirilince denetim harfi yakalamalı (JS denetimHarfi'nin vaadi). */
    private static void tekHarfTaramasi(String parola) {
        String temiz = parola.replace("-", "");
        int yakalanan = 0;
        int denenen = 0;
        for (int i = 0; i < temiz.length(); i++) {
            for (int j = 0; j < FabrikaAnahtari.ALFABE.length(); j++) {
                char c = FabrikaAnahtari.ALFABE.charAt(j);
                if (c == temiz.charAt(i)) {
                    continue;
                }
                String bozuk = temiz.substring(0, i) + c + temiz.substring(i + 1);
                denenen++;
                if (FabrikaAnahtari.parolaOku(bozuk) == null) {
                    yakalanan++;
                }
            }
        }
        bak(denenen > 0 && yakalanan == denenen, "tek harf hatalarının hepsi yakalanır (" + yakalanan + "/" + denenen + ")");
    }

    private static String bozuk(String metin) {
        char son = metin.charAt(metin.length() - 5);
        char yeni = son == 'A' ? 'B' : 'A';
        return metin.substring(0, metin.length() - 5) + yeni + metin.substring(metin.length() - 4);
    }
}
