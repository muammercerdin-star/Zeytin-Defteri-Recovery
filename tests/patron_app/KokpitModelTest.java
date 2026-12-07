package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * KokpitModel: örnek kokpit cevabı (sunucunun /kokpit alanlarıyla), boş gün (hepsi 0/null) ve eksik alanlı JSON.
 * Kullanım: KokpitModelTest <tests/patron_app dizini> <vektör.json>
 */
public final class KokpitModelTest {
    private static int gecen;
    private static int toplam;

    private static void esit(Object beklenen, Object gelen, String ne) {
        toplam++;
        boolean ayni = beklenen == null ? gelen == null : beklenen.equals(gelen);
        if (ayni) {
            gecen++;
            return;
        }
        System.out.println("FAIL " + ne + " · beklenen <" + beklenen + "> gelen <" + gelen + ">");
    }

    private static void bak(boolean kosul, String ne) {
        esit(Boolean.TRUE, kosul, ne);
    }

    private static String oku(Path p) throws Exception {
        return new String(Files.readAllBytes(p), StandardCharsets.UTF_8);
    }

    private static byte[] hex(String h) {
        byte[] out = new byte[h.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        }
        return out;
    }

    /** T3b: ayar.kasa_acik (Cari sekmesi, Veresiye kartı ve Defter rozetleri buna bakar). */
    private static void kasa(String ornekJson, String eksikJson) {
        esit(false, KokpitModel.oku(ornekJson).kasaAcik, "kasa_acik false");
        esit(true, KokpitModel.oku(ornekJson.replace("\"kasa_acik\": false", "\"kasa_acik\": true")).kasaAcik, "kasa_acik true");
        esit(true, KokpitModel.oku(ornekJson.replace("\"kasa_acik\": false", "\"kasa_acik\": 1")).kasaAcik, "kasa_acik 1");
        esit(false, KokpitModel.oku(ornekJson.replace("\"kasa_acik\": false", "\"kasa_acik\": null")).kasaAcik, "kasa_acik null → kapalı");
        esit(false, KokpitModel.oku(eksikJson).kasaAcik, "alan yoksa kapalı (eski sunucu)");
        esit("05:00", KokpitModel.oku(ornekJson).gunBaslangic, "gun_baslangic sayı 5 → 05:00");
        esit("06:00", KokpitModel.oku(ornekJson.replace("\"gun_baslangic\": 5", "\"gun_baslangic\": \"06:00\"")).gunBaslangic, "gun_baslangic metin 06:00");
        esit("05:00", KokpitModel.oku(eksikJson).gunBaslangic, "gun_baslangic yoksa varsayılan 05:00");
    }

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        JSONObject v = new JSONObject(oku(Paths.get(args[1])));
        JSONArray adlar = v.getJSONArray("adlar");
        String ornekJson = oku(dir.resolve("ornek-kokpit.json"));
        ornekJson = ornekJson.replace("__IZ__", v.getString("iz"));
        for (int i = 0; i < 4; i++) {
            ornekJson = ornekJson.replace("__AD" + i + "__", adlar.getJSONObject(i).getString("metin"));
        }
        ornek(ornekJson, v, adlar);
        bosGun(oku(dir.resolve("bos-gun.json")));
        eksik(oku(dir.resolve("eksik.json")));
        bicimler();
        bozuk();
        bildirim(ornekJson);
        kasa(ornekJson, oku(dir.resolve("eksik.json")));
        kantar(ornekJson, oku(dir.resolve("eksik.json")));

        System.out.println("PASS " + gecen + "/" + toplam + " KokpitModel");
        if (gecen != toplam) {
            System.exit(1);
        }
    }

    private static void ornek(String json, JSONObject v, JSONArray adlar) {
        KokpitModel k = KokpitModel.oku(json);
        bak(k != null, "örnek okunur");
        esit("[FABRİKA]", k.fabrikaAd, "fabrika adı");
        esit("ortahan", k.kisaAd, "kısa ad");
        esit("2026-11-22", k.gun, "gün");
        esit("17:55", k.saat, "sunucu saati");
        esit(1795359300000L, k.simdi, "simdi");
        esit("17:55", KokpitModel.saat(k.simdi), "simdi Türkiye saatiyle 17:55");
        esit("litre", k.yagBirimi, "yağ birimi");
        esit(v.getString("iz"), k.anahtarIzi, "anahtar izi");
        esit(null, k.duraklama, "duraklama yok");
        bak(!k.duraklatildi(), "duraklatılmadı");
        esit(null, k.duraklamaMetni(), "duraklama metni yok");
        esit(1100.0, k.islenenKg, "işlenen kg");
        esit(220.0, k.cikanYag, "çıkan yağ");
        esit(5.0, k.randiman, "randıman");
        esit(2, k.siradaSayi, "sırada sayı");
        esit(1250.0, k.siradaKg, "sırada kg");
        esit(1, k.isleniyorSayi, "işleniyor sayı");
        esit(2, k.bittiSayi, "bitti sayı");
        esit(Integer.valueOf(1), k.teslimBekleyenSayi, "teslim bekleyen");
        esit("19:40", k.biter, "biter");
        esit(22.0, k.hakYagToplam, "hak yağı toplamı");
        esit(3100.0, k.beklenenUcretToplam, "beklenen ücret");
        esit(2, k.okunmamis, "okunmamış olay");
        esit(7L, k.sonOlayId, "son olay id");
        esit(6, k.sira.size(), "6 satır");
        esit("1.100 kg · 220 lt · 5,0 kg/lt", k.bugunMetni(), "Bugün kartı");
        esit("2 kişi · 1.250 kg", k.siradaMetni(), "Sırada kartı");
        esit("19:40", k.biterMetni(), "tahmini bitiş");
        esit("1 kişi", k.teslimMetni(), "teslim metni");
        esit("22 lt", KokpitModel.yag(k.hakYagToplam, k.yagBirimi), "hak yağı biçimi");
        esit("3.100 TL", KokpitModel.tl(k.beklenenUcretToplam), "ücret biçimi");

        KokpitModel.Satir isl = k.isleniyor();
        bak(isl != null, "işlenen satır bulunur");
        esit(Integer.valueOf(3), isl.siraNo, "işlenen sıra no");
        esit("2119", isl.kod, "işlenen kod");
        esit("18:25", isl.tahmini, "işlenen tahmini");

        byte[] sir = hex(v.getString("sir_hex"));
        byte[] anahtar = FabrikaAnahtari.adAnahtari(sir, k.kisaAd);
        esit(adlar.getJSONObject(2).getString("ad"), k.gorunenAd(isl, anahtar), "işlenen ad çözülür (JS şifresi)");
        esit("Kod 2119", k.gorunenAd(isl, null), "anahtar yoksa Kod 2119");
        byte[] yanlis = FabrikaAnahtari.adAnahtari(hex(v.getString("baska_sir_hex")), k.kisaAd);
        esit("Kod 2119", k.gorunenAd(isl, yanlis), "yanlış anahtarda Kod 2119");
        esit(adlar.getJSONObject(0).getString("ad"), k.gorunenAd(k.sira.get(0), anahtar), "1. satır adı");
        esit("Kod 2120", k.gorunenAd(k.sira.get(3), anahtar), "adı olmayan satır kodla");
        esit("Kod 2122", k.gorunenAd(k.sira.get(5), anahtar), "bozuk şifreli ad kodla");

        KokpitModel.Satir a = k.sira.get(0);
        esit(11L, a.id, "satır id");
        esit("bitti", a.durum, "satır durum");
        esit(Double.valueOf(124), a.yagKg, "satır yağ");
        esit(Double.valueOf(0.4), a.asit, "satır asit");
        esit(Double.valueOf(12.4), a.hakYag, "satır hak yağ");
        bak(a.teslim, "teslim 1 → true");
        bak(!k.sira.get(1).teslim, "teslim 0 → false");
        esit("cuval", k.sira.get(1).kap, "kap");
        esit(null, k.sira.get(1).kasa, "kasa null");
        esit("5,0 kg/lt", KokpitModel.randimanMetni(a.randiman(), "litre"), "satır randımanı");
        esit(null, k.sira.get(2).randiman(), "yağı olmayan satırın randımanı yok");

        // Duraklama: 14:05 (Türkiye) → kırmızı şerit metni.
        JSONObject o = new JSONObject(json);
        o.getJSONObject("ayar").put("duraklama", java.time.Instant.parse("2026-11-22T11:05:00Z").toEpochMilli());
        KokpitModel d = KokpitModel.oku(o.toString());
        bak(d.duraklatildi(), "duraklama okunur");
        esit("Sıra duraklatıldı (14:05'ten beri)", d.duraklamaMetni(), "duraklama şeridi");
        esit("Duraklatıldı", d.biterMetni(), "duraklamada bitiş gösterilmez");
        o.getJSONObject("ayar").put("duraklama", java.time.Instant.parse("2026-11-22T11:30:00Z").toEpochMilli());
        esit("Sıra duraklatıldı (14:30'dan beri)", KokpitModel.oku(o.toString()).duraklamaMetni(), "14:30'dan");
    }

    private static void bosGun(String json) {
        KokpitModel k = KokpitModel.oku(json);
        bak(k != null, "boş gün okunur");
        esit(0.0, k.islenenKg, "boş: işlenen 0");
        esit(0.0, k.cikanYag, "boş: yağ 0");
        esit(null, k.randiman, "boş: randıman null");
        esit(null, k.teslimBekleyenSayi, "boş: teslim null");
        esit(null, k.biter, "boş: biter null");
        esit(null, k.anahtarIzi, "boş: anahtar izi yok");
        esit("kg", k.yagBirimi, "boş: yağ birimi kg");
        esit("0 kg · 0 kg · —", k.bugunMetni(), "boş: Bugün kartı");
        esit("0 kişi · 0 kg", k.siradaMetni(), "boş: Sırada kartı");
        esit("—", k.biterMetni(), "boş: bitiş —");
        esit("—", k.teslimMetni(), "boş: teslim —");
        esit("0 TL", KokpitModel.tl(k.beklenenUcretToplam), "boş: ücret 0 TL");
        esit(null, k.isleniyor(), "boş: işlenen yok");
        esit(0, k.sira.size(), "boş: satır yok");
        esit(0, k.okunmamis, "boş: okunmamış 0");
    }

    private static void eksik(String json) {
        KokpitModel k = KokpitModel.oku(json);
        bak(k != null, "eksik alanlı JSON okunur");
        esit("", k.fabrikaAd, "eksik: fabrika adı boş");
        esit("", k.gun, "eksik: gün boş");
        esit(0L, k.simdi, "eksik: simdi 0");
        esit("litre", k.yagBirimi, "eksik: yağ birimi varsayılan litre");
        esit(12450.5, k.islenenKg, "eksik: işlenen kg");
        esit("yarın 07:30", k.biterMetni(), "eksik: 'yarın 07:30' olduğu gibi");
        esit(null, k.teslimBekleyenSayi, "eksik: sayı olmayan teslim → null");
        esit(0, k.okunmamis, "eksik: olay yok → 0");
        esit(1, k.sira.size(), "eksik: nesne olmayan satırlar atlanır");
        KokpitModel.Satir s = k.sira.get(0);
        esit(0.0, s.kg, "eksik: sayı olmayan kg → 0");
        esit("kasa", s.kap, "eksik: kap varsayılan kasa");
        esit(null, s.kod, "eksik: kod yok");
        esit("Sıra 9", k.gorunenAd(s, null), "eksik: kod yoksa sıra no");
        esit("12.450,5 kg · 0 lt · —", k.bugunMetni(), "eksik: Bugün kartı");
    }

    private static void bicimler() {
        esit("1.250 kg", KokpitModel.kg(1250), "kg binlik");
        esit("12,5 kg", KokpitModel.kg(12.5), "kg ondalık");
        esit("1.234.567 kg", KokpitModel.kg(1234567), "kg milyon");
        esit("85,5 lt", KokpitModel.yag(85.5, "litre"), "yağ litre");
        esit("85,5 kg", KokpitModel.yag(85.5, "kg"), "yağ kg");
        esit("5,0 kg/lt", KokpitModel.randimanMetni(5.0, "litre"), "randıman 5,0");
        esit("4,6 kg/lt", KokpitModel.randimanMetni(4.55, "litre"), "randıman yuvarlama");
        esit("5,0 kg/kg", KokpitModel.randimanMetni(5.0, "kg"), "randıman kg biriminde");
        esit("—", KokpitModel.randimanMetni(null, "litre"), "randıman null");
        esit("3.100 TL", KokpitModel.tl(3100), "TL tam");
        esit("3.100,50 TL", KokpitModel.tl(3100.5), "TL kuruşlu");
        esit("0 TL", KokpitModel.tl(0), "TL sıfır");
        esit("İşleniyor", KokpitModel.durumEtiketi("isleniyor"), "durum işleniyor");
        esit("Sırada", KokpitModel.durumEtiketi("sirada"), "durum sırada");
        esit("Bitti", KokpitModel.durumEtiketi("bitti"), "durum bitti");
        esit("İptal", KokpitModel.durumEtiketi("iptal"), "durum iptal");
        esit("ten", KokpitModel.saatEki("14:05"), "14:05'ten");
        esit("ten", KokpitModel.saatEki("14:00"), "14:00'ten (dört)");
        esit("den", KokpitModel.saatEki("09:20"), "09:20'den");
        esit("tan", KokpitModel.saatEki("10:40"), "10:40'tan");
        esit("dan", KokpitModel.saatEki("10:00"), "10:00'dan");
        esit("den", KokpitModel.saatEki("12:00"), "12:00'den");
        esit("dan", KokpitModel.saatEki("00:00"), "00:00'dan");
        esit("dan", KokpitModel.saatEki("16:09"), "16:09'dan");
    }

    /** Faz 3: hat eşiği ve "bildirim" alanı (eski sunucuda alan yoksa null). */
    private static void bildirim(String ornekJson) throws Exception {
        KokpitModel k = KokpitModel.oku(ornekJson);
        esit(Integer.valueOf(60), k.hatEsikDk, "hat eşiği 60");
        esit(Boolean.TRUE, k.cihazKayitli, "bildirim: cihaz kayıtlı");
        esit(Integer.valueOf(0), k.bildirimGece, "bildirim: gece 0");
        JSONObject o = new JSONObject(ornekJson);
        o.remove("bildirim");
        o.getJSONObject("ayar").put("hat_esik_dk", JSONObject.NULL);
        KokpitModel eski = KokpitModel.oku(o.toString());
        esit(null, eski.cihazKayitli, "bildirim alanı yoksa cihazKayitli null (eski sunucu)");
        esit(null, eski.bildirimGece, "bildirim alanı yoksa gece null");
        esit(null, eski.hatEsikDk, "hat eşiği null → kapalı");
        o.put("bildirim", new JSONObject("{\"cihaz_kayitli\":false,\"gece\":null}"));
        KokpitModel kayitsiz = KokpitModel.oku(o.toString());
        esit(Boolean.FALSE, kayitsiz.cihazKayitli, "bildirim: kayıtsız → false (yeniden kayıt tetiklenir)");
        esit(null, kayitsiz.bildirimGece, "bildirim: gece null");
        o.put("bildirim", new JSONObject("{}"));
        esit(null, KokpitModel.oku(o.toString()).cihazKayitli, "bildirim nesnesi boşsa null");
        esit(null, KokpitModel.oku("{}").cihazKayitli, "boş kokpit: null");
    }

    private static void bozuk() {
        esit(null, KokpitModel.oku(null), "null → null");
        esit(null, KokpitModel.oku(""), "boş metin → null");
        esit(null, KokpitModel.oku("[1,2]"), "dizi → null");
        esit(null, KokpitModel.oku("<html>"), "HTML → null");
        KokpitModel k = KokpitModel.oku("{}");
        bak(k != null && k.sira.isEmpty() && k.islenenKg == 0, "boş nesne → sıfırlar");
    }

    /** T8: ayar.kantar_acik ve satırlardaki opsiyonel brüt / ara / dara alanları. */
    private static void kantar(String ornekJson, String eksikJson) throws Exception {
        KokpitModel eski = KokpitModel.oku(ornekJson);
        bak(!eski.kantarAcik, "kantar: ayar yoksa kapalı");
        esit(null, eski.sira.get(0).kantar, "kantar: alanları olmayan eski satırda kantar null");
        bak(!KokpitModel.oku(eksikJson).kantarAcik, "kantar: eksik JSON'da kapalı");

        JSONObject o = new JSONObject(ornekJson);
        o.getJSONObject("ayar").put("kantar_acik", 1);
        JSONObject ilk = o.getJSONArray("sira").getJSONObject(0);
        ilk.put("brut_kg", 3420);
        ilk.put("dara_kg", 2570);
        ilk.put("tartim_kaynak", "KANTAR");
        JSONObject ikinci = o.getJSONArray("sira").getJSONObject(1);
        ikinci.put("brut_kg", 5000);
        ikinci.put("ara_kg", 3200);
        ikinci.put("tartim_kaynak", "ELLE");

        KokpitModel acik = KokpitModel.oku(o.toString());
        bak(acik.kantarAcik, "kantar: kantar_acik 1 -> true");
        KantarModel.Satir k0 = acik.sira.get(0).kantar;
        bak(k0 != null && !k0.daraBekliyor() && k0.kantarKaydiMi(), "kantar: 1. satır tam tartım");
        esit("Brüt 3.420 · dara 2.570 kg", KantarModel.defterSatiri(k0), "kantar: 1. satır defter özeti");
        KantarModel.Satir k1 = acik.sira.get(1).kantar;
        bak(k1 != null && k1.daraBekliyor() && !k1.kantarKaydiMi(), "kantar: 2. satır ara tartım / dara bekliyor");
        esit("Brüt 5.000 · ara 3.200 kg · dara bekleniyor", KantarModel.defterSatiri(k1), "kantar: 2. satır defter özeti");
    }
}
