package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * T9 kabul testi: web (raporHesap.js + anahtar.js) ile Patron Android (RaporModel.java + FabrikaAnahtari.java)
 * aynı ortak örnek veride, aynı dönemlerde, aynı şifreli satırlarda birebir aynı rakamları ve metinleri üretir.
 */
public final class RaporModelTest {

    private static int gecti = 0;

    private static void esit(Object gercek, Object beklenen, String ad) {
        gecti++;
        boolean ayni = (gercek == null && beklenen == null) || (gercek != null && gercek.equals(beklenen));
        if (!ayni) {
            throw new AssertionError("FAIL " + ad + ": gercek=" + gercek + " beklenen=" + beklenen);
        }
    }

    private static void esitDouble(Double gercek, Double beklenen, String ad) {
        gecti++;
        if (gercek == null && beklenen == null) {
            return;
        }
        if (gercek == null || beklenen == null || Math.abs(gercek - beklenen) > 1e-6) {
            throw new AssertionError("FAIL " + ad + ": gercek=" + gercek + " beklenen=" + beklenen);
        }
    }

    private static byte[] hexBayt(String hex) {
        int n = hex.length() / 2;
        byte[] out = new byte[n];
        for (int i = 0; i < n; i++) {
            out[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    private static Double opsDouble(JSONObject o, String alan) {
        if (o == null || !o.has(alan) || o.isNull(alan)) {
            return null;
        }
        return o.getDouble(alan);
    }

    private static Integer opsInt(JSONObject o, String alan) {
        if (o == null || !o.has(alan) || o.isNull(alan)) {
            return null;
        }
        return o.getInt(alan);
    }

    private static String opsStr(JSONObject o, String alan) {
        if (o == null || !o.has(alan) || o.isNull(alan)) {
            return null;
        }
        return o.getString(alan);
    }

    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            throw new IllegalArgumentException("rapor.json yolu gerekli");
        }
        String ham = new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8);
        JSONObject kok = new JSONObject(ham);

        byte[] sir = hexBayt(kok.getString("sir_hex"));
        String kisaAd = kok.getString("kisa_ad");
        byte[] veriAnahtari = FabrikaAnahtari.veriAnahtari(sir, kisaAd);

        String kasaJson = kok.getJSONObject("ham_kasa").toString();
        String cariJson = kok.getJSONObject("ham_cari").toString();
        String depoJson = kok.getJSONObject("ham_depo").toString();
        String pirinaJson = kok.getJSONObject("ham_pirina").toString();
        String personelJson = kok.getJSONObject("ham_personel").toString();

        // 1) Europe/Istanbul gün başlangıcı sınır testleri (05:00 ve 06:30)
        JSONArray sinirlar = kok.getJSONArray("sinir_testleri");
        for (int i = 0; i < sinirlar.length(); i++) {
            JSONObject st = sinirlar.getJSONObject(i);
            long ms = st.getLong("ms");
            String baslangic = st.getString("baslangic");
            String beklenenGun = st.getString("gun");
            esit(RaporModel.yaghaneGunu(ms, baslangic), beklenenGun, "sınır[" + i + "] " + baslangic);
        }

        // 2) Tüm senaryolarda web raporHesap.js ile birebir eşitlik
        JSONArray senaryolar = kok.getJSONArray("senaryolar");
        for (int i = 0; i < senaryolar.length(); i++) {
            JSONObject s = senaryolar.getJSONObject(i);
            String ad = s.getString("ad");
            String donem = s.getString("donem");
            boolean paraAcik = s.getBoolean("para_acik");
            boolean stokAcik = s.getBoolean("stok_acik");
            boolean personelAcik = s.getBoolean("personel_acik");
            String raporJson = s.getJSONObject("ham_rapor").toString();

            RaporModel m = RaporModel.kur(
                    donem,
                    raporJson,
                    kasaJson,
                    cariJson,
                    depoJson,
                    pirinaJson,
                    personelJson,
                    "litre",
                    "05:00",
                    paraAcik,
                    stokAcik,
                    personelAcik,
                    veriAnahtari,
                    kisaAd
            );
            esit(m != null, true, ad + ": model kuruldu");

            JSONObject b = s.getJSONObject("beklenen");
            esit(m.donem, b.getString("donem"), ad + ": donem");
            esit(m.donemAdi, b.getString("donemAdi"), ad + ": donemAdi");
            esit(m.bas, b.getString("bas"), ad + ": bas");
            esit(m.son, b.getString("son"), ad + ": son");
            esit(m.bugun, b.getString("bugun"), ad + ": bugun");
            esit(m.gunBaslangic, b.getString("gunBaslangic"), ad + ": gunBaslangic");
            esit(m.yagBirimi, b.getString("yagBirimi"), ad + ": yagBirimi");
            esit(m.bos, b.getBoolean("bos"), ad + ": bos");

            // İşletme
            JSONObject biz = b.getJSONObject("isletme");
            RaporModel.IsletmeOzet iz = m.isletme;
            esit(iz.gunSayisi, biz.getInt("gunSayisi"), ad + ": gunSayisi");
            esit(iz.eskiOzetVar, biz.getBoolean("eskiOzetVar"), ad + ": eskiOzetVar");
            esit(iz.musteriSayisi, biz.getInt("musteriSayisi"), ad + ": musteriSayisi");
            esit(iz.gelenSayisi, biz.getInt("gelenSayisi"), ad + ": gelenSayisi");
            esit(iz.iptalSayisi, biz.getInt("iptalSayisi"), ad + ": iptalSayisi");
            esitDouble(iz.gelenKg, biz.getDouble("gelenKg"), ad + ": gelenKg");
            esit(iz.islenenSayisi, biz.getInt("islenenSayisi"), ad + ": islenenSayisi");
            esitDouble(iz.islenenKg, biz.getDouble("islenenKg"), ad + ": islenenKg");
            esitDouble(iz.yag, biz.getDouble("yag"), ad + ": yag");
            esitDouble(iz.yagliKg, biz.getDouble("yagliKg"), ad + ": yagliKg");
            esit(iz.baslayanSayisi, biz.getInt("baslayanSayisi"), ad + ": baslayanSayisi");
            esit(iz.beklemeMs, biz.getLong("beklemeMs"), ad + ": beklemeMs");
            esitDouble(iz.ortalamaRandiman, opsDouble(biz, "ortalamaRandiman"), ad + ": ortalamaRandiman");
            esit(iz.ortalamaBeklemeDk, opsInt(biz, "ortalamaBeklemeDk"), ad + ": ortalamaBeklemeDk");

            JSONArray bGrafik = biz.getJSONArray("grafikGunler");
            esit(iz.grafikGunler.size(), bGrafik.length(), ad + ": grafik boyut");
            for (int g = 0; g < bGrafik.length(); g++) {
                JSONObject bg = bGrafik.getJSONObject(g);
                RaporModel.GrafikGun gg = iz.grafikGunler.get(g);
                esit(gg.gun, bg.getString("gun"), ad + ": grafik[" + g + "].gun");
                esit(gg.kisaTarih, bg.getString("kisaTarih"), ad + ": grafik[" + g + "].kisaTarih");
                esit(gg.kgBasamak, bg.getInt("kgBasamak"), ad + ": grafik[" + g + "].kgBasamak");
                esit(gg.randimanBasamak, bg.getInt("randimanBasamak"), ad + ": grafik[" + g + "].randimanBasamak");
                esit(gg.bugunMu, bg.getBoolean("bugunMu"), ad + ": grafik[" + g + "].bugunMu");
            }

            // Para ve cari
            if (b.isNull("para")) {
                esit(m.para, null, ad + ": para null");
            } else {
                JSONObject bp = b.getJSONObject("para");
                JSONObject bt = bp.getJSONObject("tahsilat");
                RaporModel.ParaOzet p = m.para;
                esit(p != null, true, ad + ": para dolu");
                esit(p.tahsilatToplam, bt.getLong("toplam"), ad + ": tahsilatToplam");
                esit(p.tahsilatNakit, bt.getLong("nakit"), ad + ": tahsilatNakit");
                esit(p.tahsilatKart, bt.getLong("kart"), ad + ": tahsilatKart");
                esit(p.tahsilatHavale, bt.getLong("havale"), ad + ": tahsilatHavale");
                esit(p.tahsilatDuzeltme, bt.getLong("duzeltme"), ad + ": tahsilatDuzeltme");
                esit(p.tahsilatNet, bt.getLong("net"), ad + ": tahsilatNet");
                esit(p.digerGiris, bp.getLong("digerGiris"), ad + ": digerGiris");
                esit(p.toplamGiris, bp.getLong("toplamGiris"), ad + ": toplamGiris");
                esit(p.masrafToplam, bp.getLong("masrafToplam"), ad + ": masrafToplam");
                esit(p.toplamCikis, bp.getLong("toplamCikis"), ad + ": toplamCikis");
                esit(p.netKurus, bp.getLong("netKurus"), ad + ": netKurus");
                esit(p.donemBorc, bp.getLong("donemBorc"), ad + ": donemBorc");
                esit(p.donemAlacak, bp.getLong("donemAlacak"), ad + ": donemAlacak");
                esit(p.toplamHesap, bp.getLong("toplamHesap"), ad + ": toplamHesap");
                esit(p.pesinAlinan, bp.getLong("pesinAlinan"), ad + ": pesinAlinan");
                esit(p.veresiyeYazilan, bp.getLong("veresiyeYazilan"), ad + ": veresiyeYazilan");
                esit(p.eskiBorctanToplanan, bp.getLong("eskiBorctanToplanan"), ad + ": eskiBorctanToplanan");
                esit(p.veresiyeDegisimi, bp.getLong("veresiyeDegisimi"), ad + ": veresiyeDegisimi");
                esit(p.kasaHareketSayisi, bp.getInt("kasaHareketSayisi"), ad + ": kasaHareketSayisi");
                esit(p.kasaIptal, bp.getInt("kasaIptal"), ad + ": kasaIptal");
                esit(p.kasaCozulemeyen, bp.getInt("kasaCozulemeyen"), ad + ": kasaCozulemeyen");
                esit(p.cariHareketSayisi, bp.getInt("cariHareketSayisi"), ad + ": cariHareketSayisi");
                esit(p.cariCozulemeyen, bp.getInt("cariCozulemeyen"), ad + ": cariCozulemeyen");

                JSONArray bm = bp.getJSONArray("masrafDagilimi");
                esit(p.masrafDagilimi.size(), bm.length(), ad + ": masrafDagilimi boyut");
                for (int k = 0; k < bm.length(); k++) {
                    JSONObject bmk = bm.getJSONObject(k);
                    RaporModel.MasrafKalem mk = p.masrafDagilimi.get(k);
                    esit(mk.kategori, bmk.getString("kategori"), ad + ": masraf[" + k + "].kategori");
                    esit(mk.ad, bmk.getString("ad"), ad + ": masraf[" + k + "].ad");
                    esit(mk.kurus, bmk.getLong("kurus"), ad + ": masraf[" + k + "].kurus");
                    esitDouble(mk.yuzde, bmk.getDouble("yuzde"), ad + ": masraf[" + k + "].yuzde");
                    esit(mk.basamak, bmk.getInt("basamak"), ad + ": masraf[" + k + "].basamak");
                }
            }

            // Stok ve pirina
            if (b.isNull("stok")) {
                esit(m.stok, null, ad + ": stok null");
            } else {
                JSONObject bs = b.getJSONObject("stok");
                RaporModel.StokOzet st = m.stok;
                esit(st != null, true, ad + ": stok dolu");
                esitDouble(st.tankGirisLt, bs.getDouble("tankGirisLt"), ad + ": tankGirisLt");
                esitDouble(st.tankCikisLt, bs.getDouble("tankCikisLt"), ad + ": tankCikisLt");
                esitDouble(st.tankNetLt, bs.getDouble("tankNetLt"), ad + ": tankNetLt");
                esitDouble(st.hakYagGirisLt, bs.getDouble("hakYagGirisLt"), ad + ": hakYagGirisLt");
                esit(st.tankHareketSayisi, bs.getInt("tankHareketSayisi"), ad + ": tankHareketSayisi");
                esitDouble(st.depoMevcutLt, opsDouble(bs, "depoMevcutLt"), ad + ": depoMevcutLt");
                esitDouble(st.pirinaTon, bs.getDouble("pirinaTon"), ad + ": pirinaTon");
                esit(st.pirinaGunSayisi, bs.getInt("pirinaGunSayisi"), ad + ": pirinaGunSayisi");

                JSONArray btt = bs.getJSONArray("tankTurleri");
                esit(st.tankTurleri.size(), btt.length(), ad + ": tankTurleri boyut");
                for (int t = 0; t < btt.length(); t++) {
                    JSONObject bt = btt.getJSONObject(t);
                    RaporModel.TankTurOzet tt = st.tankTurleri.get(t);
                    esit(tt.tur, bt.getString("tur"), ad + ": tankTur[" + t + "].tur");
                    esit(tt.ad, bt.getString("ad"), ad + ": tankTur[" + t + "].ad");
                    esitDouble(tt.girisLt, bt.getDouble("girisLt"), ad + ": tankTur[" + t + "].girisLt");
                    esitDouble(tt.cikisLt, bt.getDouble("cikisLt"), ad + ": tankTur[" + t + "].cikisLt");
                    esitDouble(tt.netLt, bt.getDouble("netLt"), ad + ": tankTur[" + t + "].netLt");
                }
            }

            // Personel
            if (b.isNull("personel")) {
                esit(m.personel, null, ad + ": personel null");
            } else {
                JSONObject bper = b.getJSONObject("personel");
                esit(m.personel != null, true, ad + ": personel dolu");
                esit(m.personel.yevmiyeToplam, bper.getLong("yevmiyeToplam"), ad + ": yevmiyeToplam");
                esit(m.personel.odemeSayisi, bper.getInt("odemeSayisi"), ad + ": odemeSayisi");
                esit(m.personel.cozulemeyen, bper.getInt("cozulemeyen"), ad + ": personel.cozulemeyen");
            }

            // Biçimler web ile birebir aynı
            JSONObject bic = s.getJSONObject("bicimler");
            esit(RaporModel.kgYaz(iz.islenenKg), bic.getString("islenen_kg"), ad + ": bicim kg");
            esit(RaporModel.yagYaz(iz.yag, m.yagBirimi), bic.getString("cikan_yag"), ad + ": bicim yag");
            esit(RaporModel.randimanYaz(iz.ortalamaRandiman, m.yagBirimi), bic.getString("randiman"), ad + ": bicim randiman");
            esit(RaporModel.beklemeYaz(iz.ortalamaBeklemeDk), bic.getString("bekleme"), ad + ": bicim bekleme");
            if (m.para != null) {
                esit(RaporModel.isaretliTlYaz(m.para.netKurus), opsStr(bic, "kasa_net"), ad + ": bicim kasa_net");
                esit(RaporModel.isaretliTlYaz(m.para.veresiyeDegisimi), opsStr(bic, "veresiye"), ad + ": bicim veresiye");
            }
        }

        // 3) Depo sayfa birleştirme yardımcısı
        String birlesik = RaporModel.birlestirDepoSayfalari(Arrays.asList(
                "{\"tanklar\":[{\"id\":1,\"tur\":\"HAK\"}],\"hareketler\":[{\"id\":10}]}",
                "{\"tanklar\":[{\"id\":1,\"tur\":\"HAK\"}],\"hareketler\":[{\"id\":11}]}"
        ));
        esit(RaporModel.depoHareketSayisi(birlesik), 2, "depo sayfa birleştirme 2 hareket");
        esit(RaporModel.depoSonKimlik(birlesik), 11L, "depo son kimlik 11");

        // 4) YD42 İş 5: Dönem düğme yazıları, ayın 1'i / yılbaşı / Şubat aralıkları ve önbellek eşleşmesi.
        JSONArray webDonemler = kok.getJSONArray("donemler");
        esit(RaporModel.DONEMLER.length, webDonemler.length(), "dönem sayısı web ile aynı (ozel hariç 7)");
        esit(RaporModel.donemNormalize("ozel"), RaporModel.DONEM_GUN, "Tarih seç (ozel) eklenmedi");
        for (int i = 0; i < webDonemler.length(); i++) {
            JSONObject d = webDonemler.getJSONObject(i);
            String id = d.getString("id");
            esit(RaporModel.DONEMLER[i], id, "dönem sırası[" + i + "]");
            esit(RaporModel.donemAdi(id), d.getString("ad"), "donemAdi " + id);
            esit(RaporModel.donemEtiketi(id), d.getString("etiket"), "donemEtiketi " + id);
        }
        JSONArray aralikTestleri = kok.getJSONArray("aralik_testleri");
        for (int i = 0; i < aralikTestleri.length(); i++) {
            JSONObject t = aralikTestleri.getJSONObject(i);
            String bugun = t.getString("bugun");
            String donem = t.getString("donem");
            JSONObject ba = t.getJSONObject("aralik");
            RaporModel.Aralik ja = RaporModel.donemAraligi(bugun, donem);
            String etiket = bugun + "/" + donem;
            esit(ja.bas, ba.getString("bas"), etiket + " bas");
            esit(ja.son, ba.getString("son"), etiket + " son");
            esit(ja.gunSayisi, ba.getInt("gunSayisi"), etiket + " gunSayisi");
            esit(ja.ad, ba.getString("ad"), etiket + " ad");
        }
        // Dün ve Geçen ay için bitiş günü bugün değildir; bugünkü kayıtlar süzülür.
        RaporModel.Aralik yilbasiDun = RaporModel.donemAraligi("2027-01-01", RaporModel.DONEM_DUN);
        esit(yilbasiDun.bas, "2026-12-31", "yılbaşı dün bas=2026-12-31");
        esit(yilbasiDun.son, "2026-12-31", "yılbaşı dün son=2026-12-31");
        RaporModel.Aralik yilbasiGecenAy = RaporModel.donemAraligi("2027-01-01", RaporModel.DONEM_GECEN_AY);
        esit(yilbasiGecenAy.bas, "2026-12-01", "yılbaşı geçen ay bas=2026-12-01");
        esit(yilbasiGecenAy.son, "2026-12-31", "yılbaşı geçen ay son=2026-12-31");
        RaporModel.Aralik ayinBiriGecenAy = RaporModel.donemAraligi("2026-12-01", RaporModel.DONEM_GECEN_AY);
        esit(ayinBiriGecenAy.bas, "2026-11-01", "ayın 1'i geçen ay bas=2026-11-01");
        esit(ayinBiriGecenAy.son, "2026-11-30", "ayın 1'i geçen ay son=2026-11-30");
        esit(ayinBiriGecenAy.gunSayisi, 30, "ayın 1'i geçen ay 30 gün");

        // Önbellek başka dönemin ya da başka günün yerine gösterilmez.
        String bugunRapor = "{\"bugun\":\"2026-12-08\",\"bas\":\"2026-12-08\",\"son\":\"2026-12-08\",\"gunler\":[]}";
        String dunRapor = "{\"bugun\":\"2026-12-08\",\"bas\":\"2026-12-07\",\"son\":\"2026-12-07\",\"gunler\":[]}";
        String gecenAyRapor = "{\"bugun\":\"2026-12-08\",\"bas\":\"2026-11-01\",\"son\":\"2026-11-30\",\"gunler\":[]}";
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_GUN, bugunRapor, "2026-12-08"), true, "bugün önbelleği bugüne uyar");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_DUN, bugunRapor, "2026-12-08"), false, "bugün önbelleği Dün yerine gösterilmez");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_DUN, dunRapor, "2026-12-08"), true, "dün önbelleği Dün'e uyar");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_DUN, dunRapor, "2026-12-09"), false, "ertesi gün eski Dün önbelleği gösterilmez");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_GUN, bugunRapor, "2026-12-07"), true, "kokpit dünkü kalsa da taze rapor gösterilir");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_GECEN_AY, gecenAyRapor, "2026-12-08"), true, "geçen ay önbelleği Geçen ay'a uyar");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_BU_AY, gecenAyRapor, "2026-12-08"), false, "geçen ay önbelleği Bu ay yerine gösterilmez");
        esit(RaporModel.onbellekUyarMi(RaporModel.DONEM_GECEN_AY, gecenAyRapor, null), true, "çevrimdışı (beklenenBugun null) uyumlu önbellek kullanılır");

        // Rapor JSON'unda aralık dışı günler gelse bile günlük liste yalnız [bas, son] içini gösterir.
        String karisikDun = "{\"bugun\":\"2026-12-08\",\"bas\":\"2026-12-07\",\"son\":\"2026-12-07\",\"gunler\":["
                + "{\"gun\":\"2026-12-08\",\"islenen\":5,\"islenen_kg\":1000,\"yag_kg\":200,\"yagli_kg\":1000},"
                + "{\"gun\":\"2026-12-07\",\"islenen\":2,\"islenen_kg\":400,\"yag_kg\":80,\"yagli_kg\":400}]}";
        RaporModel dunModel = RaporModel.kur(RaporModel.DONEM_DUN, karisikDun, kasaJson, cariJson,
                depoJson, pirinaJson, null, "litre", "05:00", true, true, false, veriAnahtari, kisaAd);
        esit(dunModel != null && dunModel.isletme.gunler.size() == 1, true, "Dün günlük listede yalnız 1 gün");
        esit(dunModel.isletme.gunler.get(0).gun, "2026-12-07", "Dün günlük listede bugünkü satır dışlandı");

        Arrays.fill(veriAnahtari, (byte) 0);
        Arrays.fill(sir, (byte) 0);
        System.out.println("PASS: " + gecti + " T9 RaporModel ortak web↔Android doğrulaması");
    }
}
