package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * T3b ortak veri testi: tests/patron_app/cari.mjs web'in gerçek anahtar.js + cari.js koduyla ornek-cari.json'dan
 * sunucu biçiminde şifreli veri ve beklenen sonuçları üretir; CariModel şifreli hâlden aynı bakiye, ekstre, borçlular,
 * özet, rozet, TL biçimi ve arama sonuçlarını bulmalı. Kullanım: CariModelTest <cari.json>
 */
public final class CariModelTest {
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

    private static void esit(Object beklenen, Object bulunan, String ne) {
        boolean ok = JsonEsit.esit(beklenen, bulunan);
        if (!ok) {
            System.out.println("  beklenen=" + beklenen + " bulunan=" + bulunan);
        }
        bak(ok, ne);
    }

    private static byte[] hex(String h) {
        byte[] out = new byte[h.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        }
        return out;
    }

    private static Object kutu(Long v) {
        return v == null ? JSONObject.NULL : v;
    }

    private static Object kutu(Double v) {
        return v == null ? JSONObject.NULL : v;
    }

    public static void main(String[] args) throws Exception {
        JSONObject v = new JSONObject(new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8));
        String kisaAd = v.getString("kisa_ad");
        byte[] anahtar = FabrikaAnahtari.veriAnahtari(hex(v.getString("sir_hex")), kisaAd);
        long simdi = v.getLong("simdi");
        String gun = v.getString("gun");
        JSONObject b = v.getJSONObject("beklenen");
        CariModel m = CariModel.kur(v.getJSONObject("ham_uretici").toString(), v.getJSONObject("ham_cari").toString(), anahtar, kisaAd);
        bak(m != null, "model kuruldu");

        // ---------------------------------------------------------- toplamlar
        esit(b.get("toplam_veresiye"), m.toplamVeresiye(), "toplam veresiye");
        esit(b.get("borclu_sayisi"), m.borcluSayisi(), "borçlu sayısı");
        esit(b.get("fabrikanin_borcu"), m.fabrikaninBorcu(), "fabrikanın borcu");
        esit(b.get("bakiye_tumu"), CariModel.bakiye(m.hareketler), "bütün hareketlerin bakiyesi");
        esit(b.get("eksik_tumu"), CariModel.eksik(m.hareketler), "çözülemeyen satır (eksik)");
        esit(b.get("eksik_tumu"), m.okunamayanHareketSayisi(), "okunamayanHareketSayisi web eksik ile aynı");
        JSONObject bekOkunamayan = b.getJSONObject("okunamayan");
        java.util.Map<Long, Integer> jOkunamayan = m.okunamayanHaritasi();
        esit(bekOkunamayan.length(), jOkunamayan.size(), "okunamayanHaritasi boyutu web ile aynı");
        esit(bekOkunamayan.length(), m.okunamayanUreticiSayisi(), "okunamayanUreticiSayisi web ile aynı");
        Iterator<String> oit = bekOkunamayan.keys();
        while (oit.hasNext()) {
            String okId = oit.next();
            esit(bekOkunamayan.getInt(okId), jOkunamayan.get(Long.parseLong(okId)), "okunamayan[" + okId + "] web ile aynı");
        }
        bak(m.cozulemeyen == 2, "çözülemeyen: 1 üretici + 1 hareket = 2 (bulunan " + m.cozulemeyen + ")");
        JSONArray bor = b.getJSONArray("borclular");
        List<CariModel.Satir> jb = m.borclular(simdi);
        bak(bor.length() == jb.size(), "borçlular sayısı");
        for (int i = 0; i < Math.min(bor.length(), jb.size()); i++) {
            esit(bor.getJSONObject(i).get("id"), jb.get(i).uretici.id, "borçlular " + i + ". sıra (büyükten küçüğe)");
            esit(bor.getJSONObject(i).get("bakiye"), jb.get(i).bakiye, "borçlular " + i + ". bakiye");
        }

        // ---------------------------------------------------------- üretici başına: ad, bakiye, özet, ekstre
        JSONObject ur = b.getJSONObject("uretici");
        Iterator<String> it = ur.keys();
        while (it.hasNext()) {
            String k = it.next();
            long id = Long.parseLong(k);
            JSONObject e = ur.getJSONObject(k);
            CariModel.Uretici u = m.uretici(id);
            bak(u != null, "üretici " + k + " var");
            if (u == null) {
                continue;
            }
            esit(e.get("ad"), u.ad, k + ": ad (Türkçe)");
            esit(e.get("koy"), u.koy, k + ": köy");
            esit(e.get("not"), u.not, k + ": not");
            esit(e.get("cozulemedi"), u.cozulemedi, k + ": çözülemedi işareti");
            List<CariModel.Hareket> hs = m.ureticininHareketleri(id);
            long bakiye = CariModel.bakiye(hs);
            esit(e.get("bakiye"), bakiye, k + ": bakiye");
            esit(e.get("eksik"), CariModel.eksik(hs), k + ": eksik");
            esit(e.get("bakiye_yaz"), CariModel.bakiyeYaz(bakiye), k + ": bakiyeYaz");
            esit(e.get("bakiye_cumlesi"), CariModel.bakiyeCumlesi(bakiye), k + ": bakiyeCumlesi");
            CariModel.Ozet oz = CariModel.ozet(hs, simdi);
            JSONObject eo = e.getJSONObject("ozet");
            esit(eo.get("bakiye"), oz.bakiye, k + ": özet bakiye");
            esit(eo.get("sonOdeme"), kutu(oz.sonOdeme), k + ": son ödeme");
            esit(eo.get("son_odeme_yaz"), oz.sonOdeme == null ? JSONObject.NULL : CariModel.uzunTarih(oz.sonOdeme), k + ": son ödeme yazısı");
            esit(eo.get("sikim"), oz.sikim, k + ": sezon sıkım");
            esit(eo.get("kg"), oz.kg, k + ": sezon kg");
            esit(eo.get("yag"), oz.yag, k + ": sezon yağ");
            esit(eo.get("hakYag"), oz.hakYag, k + ": hak yağı");
            esit(eo.get("randiman"), kutu(oz.randiman), k + ": randıman");
            esit(eo.get("para"), oz.para, k + ": para ile");
            esit(eo.get("yagIle"), oz.yagIle, k + ": yağ ile");
            esit(eo.get("karisik"), oz.karisik, k + ": karışık");
            esit(eo.get("sezon"), oz.sezon, k + ": sezon yılı");
            esit(eo.get("eksik"), oz.eksik, k + ": özet eksik");
            esit(eo.get("odeme_sekli_yazi"), CariModel.odemeSekliYazi(oz), k + ": ödeme şekli yazısı");
            JSONArray ee = e.getJSONArray("ekstre");
            List<CariModel.EkstreSatiri> je = CariModel.ekstre(hs);
            bak(ee.length() == je.size(), k + ": ekstre satır sayısı (silindi hariç)");
            for (int i = 0; i < Math.min(ee.length(), je.size()); i++) {
                JSONObject s = ee.getJSONObject(i);
                CariModel.EkstreSatiri j = je.get(i);
                String ad = k + ": ekstre " + i;
                esit(s.get("id"), j.h.id, ad + " sırası (zaman, kimlik)");
                esit(s.get("borc"), kutu(j.borc), ad + " borç");
                esit(s.get("alacak"), kutu(j.alacak), ad + " alacak");
                esit(s.get("bakiye"), j.bakiye, ad + " yürüyen bakiye");
                esit(s.get("ters"), j.ters, ad + " ters");
                esit(s.get("duzeltildi"), kutu(j.duzeltildi), ad + " düzeltildi");
                esit(s.get("islem"), CariModel.islemMetni(j.h), ad + " işlem metni");
                esit(s.get("tarih"), CariModel.kisaTarih(j.h.zaman), ad + " kısa tarih");
            }
        }

        // ---------------------------------------------------------- Defter rozetleri
        JSONObject rz = b.getJSONObject("rozetler");
        JSONObject odRz = b.getJSONObject("odeme_rozetleri");
        Iterator<String> ri = rz.keys();
        while (ri.hasNext()) {
            String k = ri.next();
            long siraId = Long.parseLong(k);
            JSONObject e = rz.getJSONObject(k);
            CariModel.Rozet r = m.rozet(siraId);
            esit(e.get("durum"), r.durum.name(), "rozet " + k + ": durum");
            esit(e.get("borc"), r.borcKurus, "rozet " + k + ": borç");
            esit(e.get("hak"), r.hakLt, "rozet " + k + ": hak lt");
            esit(e.get("sekiller"), new JSONArray(r.sekiller), "rozet " + k + ": şekiller");
            esit(e.get("metin"), r.metin(), "rozet " + k + ": metin");
            JSONObject o = odRz.getJSONObject(k);
            esit(o.get("teslim_var"), new JSONArray(CariModel.odemeRozetleri(true, m, siraId)), "odemeRozetleri " + k + " teslim=true");
            esit(o.get("teslim_yok"), new JSONArray(CariModel.odemeRozetleri(false, m, siraId)), "odemeRozetleri " + k + " teslim=false");
            esit(o.get("kapali_teslim_var"), new JSONArray(CariModel.odemeRozetleri(true, null, siraId)), "odemeRozetleri " + k + " kasa kapalı teslim=true");
            esit(o.get("kapali_teslim_yok"), new JSONArray(CariModel.odemeRozetleri(false, null, siraId)), "odemeRozetleri " + k + " kasa kapalı teslim=false");
        }
        // YD42 İş 4: teslim var ama cari satırı yok → "Teslim edildi · Parası yazılmadı"; kasa kapalıyken yok.
        bak(m.parasizTeslimMi(99999L, true), "YD36: teslim var cari yok → parasizTeslimMi true");
        bak(!m.parasizTeslimMi(99999L, false), "YD36: teslim yok cari yok → parasizTeslimMi false");
        esit(java.util.Arrays.asList("Teslim edildi", "Parası yazılmadı"),
                CariModel.odemeRozetleri(true, m, 99999L), "YD36: teslim var cari yok → Teslim edildi + Parası yazılmadı");
        esit(java.util.Collections.singletonList("Teslim edildi"),
                CariModel.odemeRozetleri(true, null, 99999L), "YD36: kasa kapalıyken yalnız Teslim edildi");
        esit(java.util.Collections.emptyList(),
                CariModel.odemeRozetleri(false, null, 99999L), "YD36: kasa kapalıyken teslimsizde boş");
        // Yalnız silindi=1 satırı olan teslim → yine parasız teslim; çözülemeyen satırı olan teslim → parasız değil.
        List<CariModel.Hareket> pList = new ArrayList<>();
        pList.add(new CariModel.Hareket(new JSONObject("{\"id\":1,\"uretici_id\":1,\"sira_id\":501,\"zaman\":1000,\"silindi\":1,\"op_id\":\"s1\"}"),
                new JSONObject("{\"tur\":\"SIKIM\",\"tutar_kurus\":10000,\"yon\":\"B\"}")));
        pList.add(new CariModel.Hareket(new JSONObject("{\"id\":2,\"uretici_id\":1,\"sira_id\":502,\"zaman\":2000,\"silindi\":0,\"op_id\":\"s2\"}"), null));
        CariModel pm = new CariModel(new ArrayList<CariModel.Uretici>(), pList);
        bak(pm.parasizTeslimMi(501L, true), "YD36: yalnız silinmiş cari satırı olan teslim → parasız teslim");
        bak(!pm.parasizTeslimMi(502L, true), "YD36: okunamayan cari satırı olan teslim → parasız sayılmaz");
        esit(java.util.Collections.singletonList("Teslim edildi"),
                CariModel.odemeRozetleri(true, pm, 502L), "YD36: okunamayan satırda Parası yazılmadı yazmaz");
        esit(b.get("bugun_tahsilat"), m.bugunTahsilat(gun), "bugünkü tahsilat");
        esit(b.get("bugun_veresiye"), m.bugunVeresiye(gun), "bugünkü veresiye");

        // ---------------------------------------------------------- TL biçimi (cari.js tutarYaz / tlYaz / bakiyeYaz)
        JSONArray tl = b.getJSONArray("tl");
        for (int i = 0; i < tl.length(); i++) {
            JSONObject t = tl.getJSONObject(i);
            long k = t.getLong("kurus");
            esit(t.get("tutar"), CariModel.tutarYaz(k), "tutarYaz " + k);
            esit(t.get("tl"), CariModel.tlYaz(k), "tlYaz " + k);
            esit(t.get("bakiye"), CariModel.bakiyeYaz(k), "bakiyeYaz " + k);
            esit(t.get("cumle"), CariModel.bakiyeCumlesi(k), "bakiyeCumlesi " + k);
        }
        bak("2.350 TL".equals(CariModel.tlYaz(235000)), "iş emri örneği: 2.350 TL");
        bak("2.350,50 TL".equals(CariModel.tlYaz(235050)), "iş emri örneği: 2.350,50 TL");
        bak("2.350 borçlu".equals(CariModel.bakiyeYaz(235000)), "bakiyeYaz: 2.350 borçlu");
        bak("2.350,50 borçlu".equals(CariModel.bakiyeYaz(235050)), "bakiyeYaz ondalıklı: 2.350,50 borçlu");
        bak("500 alacaklı".equals(CariModel.bakiyeYaz(-50000)), "bakiyeYaz eksi: 500 alacaklı");
        bak("500,50 alacaklı".equals(CariModel.bakiyeYaz(-50050)), "bakiyeYaz eksi ondalıklı: 500,50 alacaklı");
        bak("0".equals(CariModel.bakiyeYaz(0)), "bakiyeYaz sıfır: 0");
        CariModel.Ozet ozBos = new CariModel.Ozet();
        esit("–", CariModel.odemeSekliYazi(ozBos), "odemeSekliYazi boş");
        CariModel.Ozet ozKarma = new CariModel.Ozet();
        ozKarma.para = 2;
        ozKarma.yagIle = 1;
        esit("2 kez parayla · 1 kez yağla", CariModel.odemeSekliYazi(ozKarma), "odemeSekliYazi 2 para 1 yağ");
        ozKarma.karisik = 1;
        esit("2 kez parayla · 1 kez yağla · 1 kez karışık", CariModel.odemeSekliYazi(ozKarma), "odemeSekliYazi karışık dahil");

        // ---------------------------------------------------------- Türkçe harf duyarsız arama
        List<CariModel.Satir> liste = m.liste(simdi);
        JSONArray ar = b.getJSONArray("arama");
        for (int i = 0; i < ar.length(); i++) {
            JSONObject a = ar.getJSONObject(i);
            String aranan = a.getString("aranan");
            esit(a.get("anahtar"), CariModel.aramaAnahtari(aranan), "aramaAnahtari '" + aranan + "'");
            List<Long> bulunan = new ArrayList<>();
            for (CariModel.Satir s : CariModel.ara(liste, aranan)) {
                bulunan.add(s.uretici.id);
            }
            java.util.Collections.sort(bulunan);
            List<Long> beklenen = new ArrayList<>();
            JSONArray sa = a.getJSONArray("sonuc");
            for (int j = 0; j < sa.length(); j++) {
                beklenen.add(sa.getLong(j));
            }
            java.util.Collections.sort(beklenen);
            bak(beklenen.equals(bulunan), "arama '" + aranan + "' → " + beklenen + " (bulunan " + bulunan + ")");
        }

        // ---------------------------------------------------------- patron listesi sırası (yalnız Java)
        List<Long> sira = new ArrayList<>();
        for (CariModel.Satir s : liste) {
            sira.add(s.uretici.id);
        }
        // B büyükten küçüğe (Osman 8.400, İbrahim 3.400, Hasan 2.350, Emine 1.900), A (Mehmet 500), 0 en altta (Ayşe, Zeynep).
        bak(sira.equals(java.util.Arrays.asList(6L, 5L, 1L, 3L, 2L, 4L, 7L)), "patron listesi: B büyükten küçüğe, A, sonra 0 (bulunan " + sira + ")");
        bak(liste.get(2).ozet.sikim == 3, "listede sezon sıkım sayısı (Hasan 3; önceki sezon sayılmaz)");

        // ---------------------------------------------------------- anahtar yanlış / yok
        byte[] yanlis = FabrikaAnahtari.veriAnahtari(hex("0102030405060708090a0b0c0d0e0f1011121315"), kisaAd);
        CariModel y = CariModel.kur(v.getJSONObject("ham_uretici").toString(), v.getJSONObject("ham_cari").toString(), yanlis, kisaAd);
        bak(y != null && y.cozulemeyen == y.ureticiler.size() + y.hareketler.size(), "yanlış anahtar: bütün satırlar çözülemez");
        bak(y != null && y.toplamVeresiye() == 0 && CariModel.eksik(y.hareketler) > 0, "yanlış anahtar: toplam 0, eksik > 0");
        bak(y != null && y.rozet(103).durum == CariModel.Durum.OKUNAMADI, "yanlış anahtar: rozet Okunamadı");
        CariModel n = CariModel.kur(v.getJSONObject("ham_uretici").toString(), v.getJSONObject("ham_cari").toString(), null, kisaAd);
        bak(n != null && n.cozulemeyen == n.ureticiler.size() + n.hareketler.size(), "anahtar yok: çözülmez, çökmez");
        CariModel baska = CariModel.kur(v.getJSONObject("ham_uretici").toString(), v.getJSONObject("ham_cari").toString(), anahtar, "kuzeyyag");
        bak(baska != null && baska.cozulemeyen == baska.ureticiler.size() + baska.hareketler.size(), "başka kısa ad: çözülmez");
        bak(CariModel.kur("bozuk", "{}", anahtar, kisaAd) == null, "bozuk JSON → null");
        CariModel bos = CariModel.kur("{\"ureticiler\":[]}", "{\"hareketler\":[]}", anahtar, kisaAd);
        bak(bos != null && bos.toplamVeresiye() == 0 && bos.liste(simdi).isEmpty() && bos.rozet(1).durum == CariModel.Durum.KAYIT_YOK, "boş veri");

        // ---------------------------------------------------------- küçük kenar durumlar
        bak("Ödendi".equals(new CariModel.Rozet(CariModel.Durum.ODENDI, 0, 0, new ArrayList<String>()).metin()), "şekilsiz ödendi");
        bak("13,6 lt".equals(CariModel.ltYaz(13.6)) && "10 lt".equals(CariModel.ltYaz(10)), "litre yazımı JS String() ile aynı");
        long[] g = CariModel.gunAraligi("2026-12-05");
        bak(g[1] - g[0] == 86_400_000L && CariModel.kisaTarih(g[0]).equals("05.12") && CariModel.kisaTarih(g[1] - 1).equals("06.12"),
                "gün aralığı Türkiye saati (05:00–05:00 iş günü)");
        long[] g06 = CariModel.gunAraligi("2026-12-05", "06:00");
        bak(g06[0] - g[0] == 3_600_000L && g06[1] - g06[0] == 86_400_000L, "özel gun_baslangic (06:00) +1 saat");
        bak(CariModel.gunAraligi("bozuk")[0] == 0, "bozuk gün → boş aralık");

        // P7b: borç yaşı (FIFO) web cari.js ile birebir
        long t0 = 1797768000000L; // 2026-12-20 15:00 TR
        long gunMs = 86_400_000L;
        List<CariModel.Hareket> fifo = new ArrayList<>();
        fifo.add(new CariModel.Hareket(
                new JSONObject("{\"id\":1,\"uretici_id\":9,\"zaman\":" + (t0 - 40L * gunMs) + ",\"silindi\":0,\"op_id\":\"a\"}"),
                new JSONObject("{\"tur\":\"SIKIM\",\"tutar_kurus\":100000,\"yon\":\"B\"}")));
        fifo.add(new CariModel.Hareket(
                new JSONObject("{\"id\":2,\"uretici_id\":9,\"zaman\":" + (t0 - 35L * gunMs) + ",\"silindi\":0,\"op_id\":\"b\"}"),
                new JSONObject("{\"tur\":\"TAHSILAT\",\"tutar_kurus\":100000,\"yon\":\"A\",\"sekil\":\"nakit\"}")));
        fifo.add(new CariModel.Hareket(
                new JSONObject("{\"id\":3,\"uretici_id\":9,\"zaman\":" + (t0 - 5L * gunMs) + ",\"silindi\":0,\"op_id\":\"c\"}"),
                new JSONObject("{\"tur\":\"SIKIM\",\"tutar_kurus\":50000,\"yon\":\"B\"}")));
        bak(Integer.valueOf(5).equals(CariModel.borcYasiGun(fifo, t0)), "P7b FIFO borç yaşı: 40 günlük ödenince kalan 5 gün");

        // YD42 İş 3: 6 okunamayan kayıt (silinmiş olan hariç) — okunamayanHaritasi, "Bilinmiyor", toplam "en az".
        List<CariModel.Uretici> uList = new ArrayList<>();
        uList.add(new CariModel.Uretici(1L, "u1", 1000L, "Ali Yılmaz", "", "", false));
        uList.add(new CariModel.Uretici(2L, "u2", 1000L, "Veli Kaya", "", "", false));
        uList.add(new CariModel.Uretici(3L, "u3", 1000L, "Ayşe Demir", "", "", false));
        uList.add(new CariModel.Uretici(4L, "u4", 1000L, "Fatma Çelik", "", "", false));
        List<CariModel.Hareket> hList = new ArrayList<>();
        // Üretici 1: 2 okunamayan, okunabilen bakiye 0 → "Bilinmiyor" (0 yazılmaz!)
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":1,\"uretici_id\":1,\"zaman\":1000,\"silindi\":0,\"op_id\":\"a1\"}"), null));
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":2,\"uretici_id\":1,\"zaman\":2000,\"silindi\":0,\"op_id\":\"a2\"}"), null));
        // Üretici 2: 3 okunamayan + 1 okunabilen 500 TL borç → listede "Bilinmiyor"
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":3,\"uretici_id\":2,\"zaman\":3000,\"silindi\":0,\"op_id\":\"b1\"}"),
                new JSONObject("{\"tur\":\"SIKIM\",\"tutar_kurus\":50000,\"yon\":\"B\"}")));
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":4,\"uretici_id\":2,\"zaman\":4000,\"silindi\":0,\"op_id\":\"b2\"}"), null));
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":5,\"uretici_id\":2,\"zaman\":5000,\"silindi\":0,\"op_id\":\"b3\"}"), null));
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":6,\"uretici_id\":2,\"zaman\":6000,\"silindi\":0,\"op_id\":\"b4\"}"), null));
        // Üretici 3: 1 okunamayan + 1 silinmiş okunamayan (silinmiş sayılmaz) → toplam 1
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":7,\"uretici_id\":3,\"zaman\":7000,\"silindi\":0,\"op_id\":\"c1\"}"), null));
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":8,\"uretici_id\":3,\"zaman\":8000,\"silindi\":1,\"op_id\":\"c2\"}"), null));
        // Üretici 4: okunamayan yok, 1.000 TL borç → kesin "1.000 borçlu"
        hList.add(new CariModel.Hareket(new JSONObject("{\"id\":9,\"uretici_id\":4,\"zaman\":9000,\"silindi\":0,\"op_id\":\"d1\"}"),
                new JSONObject("{\"tur\":\"SIKIM\",\"tutar_kurus\":100000,\"yon\":\"B\"}")));
        CariModel alti = new CariModel(uList, hList);
        esit(6, alti.okunamayanHareketSayisi(), "YD32: 6 silinmemiş okunamayan kayıt (silinmiş hariç)");
        esit(3, alti.okunamayanUreticiSayisi(), "YD32: 3 üreticinin borcu bilinmiyor");
        esit(2, alti.okunamayanHaritasi().get(1L), "YD32: üretici 1 → 2 okunamayan");
        esit(3, alti.okunamayanHaritasi().get(2L), "YD32: üretici 2 → 3 okunamayan");
        esit(1, alti.okunamayanHaritasi().get(3L), "YD32: üretici 3 → 1 okunamayan");
        esit(null, alti.okunamayanHaritasi().get(4L), "YD32: üretici 4 → okunamayan yok");
        esit(150000L, alti.toplamVeresiye(), "YD32: toplam veresiye (okunabilen B toplamı 1.500 TL)");
        esit(2, alti.borcluSayisi(), "YD32: borçlu sayısı 2");
        for (CariModel.Satir s : alti.liste(simdi)) {
            if (s.uretici.id == 4L) {
                bak(!s.bakiyeBilinmiyor(), "YD32: üretici 4 kesin");
                esit("1.000 borçlu", CariModel.bakiyeYaz(s.bakiye, s.okunamayan), "YD32: üretici 4 bakiyeYaz");
                esit("1.000 TL borçlu", CariModel.bakiyeCumlesi(s.bakiye, s.okunamayan), "YD32: üretici 4 bakiyeCumlesi");
            } else {
                bak(s.bakiyeBilinmiyor(), "YD32: üretici " + s.uretici.id + " bilinmiyor");
                esit("Bilinmiyor", CariModel.bakiyeYaz(s.bakiye, s.okunamayan), "YD32: üretici " + s.uretici.id + " → Bilinmiyor");
                esit("Bilinmiyor", CariModel.bakiyeCumlesi(s.bakiye, s.okunamayan), "YD32: üretici " + s.uretici.id + " cümle → Bilinmiyor");
            }
        }
        String toplamAlt = CariModel.toplamVeresiyeAltYazisi(alti.borcluSayisi(), alti.fabrikaninBorcu(),
                alti.okunamayanHareketSayisi(), alti.okunamayanUreticiSayisi());
        bak(toplamAlt.contains("en az; açılmayan kayıtlar hariç") && toplamAlt.contains("2 üretici borçlu")
                && toplamAlt.contains("3 kişinin borcu bilinmiyor"), "YD32: Cari toplam kartı en az + bilinmiyor notu");
        String kokpitAlt = CariModel.veresiyeKokpitAltYazisi(alti.borcluSayisi(), alti.okunamayanHareketSayisi(), 0L, 0L);
        bak(kokpitAlt.contains("en az") && kokpitAlt.contains("6 kayıt okunamadı") && kokpitAlt.contains("2 üretici"),
                "YD32: Kokpit veresiye kartı en az + 6 kayıt okunamadı");
        String temizKokpitAlt = CariModel.veresiyeKokpitAltYazisi(2, 0, 235000L, 300000L);
        esit("2 üretici · bugün +2.350 TL veresiye, 3.000 TL tahsilat", temizKokpitAlt, "YD32: okunamayan yokken eski kokpit alt yazısı");

        // YD42 İş 7: kilo düzeltme satırının sebebi islemMetni'nde ve kg farkı ozet'te (kg + randıman) yansır.
        List<CariModel.Hareket> kdList = new ArrayList<>();
        kdList.add(new CariModel.Hareket(
                new JSONObject("{\"id\":1,\"uretici_id\":9,\"sira_id\":77,\"zaman\":" + simdi + ",\"silindi\":0,\"op_id\":\"kd1\"}"),
                new JSONObject("{\"tur\":\"SIKIM\",\"tutar_kurus\":500000,\"yon\":\"B\",\"kg\":1000,\"yag\":200,\"ucret_sekli\":\"para\",\"aciklama\":\"Sıkım · 1000 kg\"}")));
        kdList.add(new CariModel.Hareket(
                new JSONObject("{\"id\":2,\"uretici_id\":9,\"sira_id\":77,\"zaman\":" + (simdi + 1000L) + ",\"silindi\":0,\"op_id\":\"kd2\"}"),
                new JSONObject("{\"tur\":\"DUZELTME\",\"tutar_kurus\":50000,\"yon\":\"A\",\"kilo_duzeltme\":true,\"kg_fark\":-100,\"aciklama\":\"Kilo düzeltmesi\",\"sebep\":\"dara eksikmiş\"}")));
        esit("Kilo düzeltmesi (sebep: dara eksikmiş)", CariModel.islemMetni(kdList.get(1)), "YD42: kilo_duzeltme sebebi islemMetni'nde");
        CariModel.Ozet kdOz = CariModel.ozet(kdList, simdi);
        esit(900.0, kdOz.kg, "YD42: kilo_duzeltme sezon kilosunu düzeltir (1000 - 100 = 900)");
        esit(4.5, kdOz.randiman, "YD42: kilo_duzeltme randımanı düzeltir (900 / 200 = 4,5)");

        System.out.println((gecen == toplam ? "PASS " : "FAIL ") + gecen + "/" + toplam + " CariModel (cari.js ile ortak veri)");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
