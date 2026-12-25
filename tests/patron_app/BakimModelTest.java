package com.zeytindefteri.app;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/**
 * T13 — BakimModel testi: web'in anahtar.js'inin şifrelediği /api/yaghane/bakim cevabını
 * BakimModel.kur ile çözer, sayaç durumlarını, şifreli içerikleri ve yanlış AAD reddini doğrular.
 */
public final class BakimModelTest {
    private static int n = 0;
    private static int bad = 0;

    private static void esit(Object a, Object b, String m) {
        n++;
        boolean eq = (a == null && b == null) || (a != null && a.equals(b));
        if (!eq) {
            bad++;
            System.out.println("FAIL " + m + ": " + a + " beklenen " + b);
        }
    }

    private static byte[] hex(String h) {
        byte[] out = new byte[h.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(h.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    public static void main(String[] args) throws Exception {
        String raw = new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8);
        JSONObject koku = new JSONObject(raw);
        byte[] sir = hex(koku.getString("sir_hex"));
        String kisa = koku.getString("kisa_ad");
        byte[] anahtar = FabrikaAnahtari.veriAnahtari(sir, kisa);
        String json = koku.getJSONObject("json").toString();

        // Bozuk/geçersiz JSON
        esit(null, BakimModel.oku(null), "null JSON -> null");
        esit(null, BakimModel.oku("{}"), "alansız JSON -> null");

        // Anahtarsız: sayaçlar okunur, tüm şifreli kayıtlar çözülemedi sayılır
        BakimModel anahtarsiz = BakimModel.oku(json);
        esit(true, anahtarsiz.bakimAcik, "anahtarsız bakimAcik okunur");
        esit(2, anahtarsiz.makineler.size(), "2 makine okunur");
        esit(3, anahtarsiz.cozulemeyen, "anahtar olmadan 3 kayıt çözülemedi");
        esit("Bakıma 20 saat kaldı", anahtarsiz.makineler.get(0).durumMetni(), "uyari makine durum metni");
        esit(true, anahtarsiz.makineler.get(1).sari(), "83% sarı eşik");
        esit(1, anahtarsiz.yaklasanSayi(), "yaklaşan makine sayısı 1");

        // Anahtarla çözüm: 2 çözülür, 1 başka op_id ile şifrelendiği için çözülemez (AAD)
        BakimModel m = BakimModel.kur(json, anahtar, kisa);
        esit(1, m.cozulemeyen, "yanlış AAD'li 1 kayıt çözülemedi");
        esit(2, m.sonKayitlar(2).size(), "sonKayitlar limit çalışır");

        BakimModel.Kayit r0 = m.kayitlar.get(0);
        esit(false, r0.cozulemedi, "1. kayıt çözüldü");
        esit("Ana rulman değişti", r0.yapilanIs, "yapilan_is");
        esit("SKF 6312 rulman", r0.degisenParca, "degisen_parca");
        esit("Hasan Usta", r0.ustaAdi, "usta_adi");
        esit(145050L, r0.tutarKurus, "tutar_kurus");
        esit("1.450,50 TL", KokpitModel.tl(r0.tutarKurus / 100.0), "tutar biçimi");
        esit("1 sa 35 dk", BakimModel.sureYazisi(r0.durusDk), "duruş biçimi");
        esit("Periyodik", BakimModel.turAdi(BakimModel.TUR_PERIYODIK), "turAdi PERIYODIK");
        esit("Arıza", BakimModel.turAdi(BakimModel.TUR_ARIZA), "turAdi ARIZA");
        esit("Parça değişimi", BakimModel.turAdi(BakimModel.TUR_PARCA), "turAdi PARCA (web ile aynı)");

        BakimModel.Kayit r1 = m.kayitlar.get(1);
        esit(true, r1.iptal, "2. kayıt iptal");
        esit("Yanlış makineye açılmış", r1.iptalSebep, "iptal_sebep");
        esit(null, r1.degisenParca, "null parça null kalır");

        BakimModel.Kayit r2 = m.kayitlar.get(2);
        esit(true, r2.cozulemedi, "başka AAD ile şifrelenen 3. kayıt reddedilir");

        if (bad > 0) {
            System.out.println("FAIL " + (n - bad) + "/" + n + " BakimModelTest");
            System.exit(1);
        }
        System.out.println("PASS " + n + "/" + n + " BakimModelTest");
    }
}
