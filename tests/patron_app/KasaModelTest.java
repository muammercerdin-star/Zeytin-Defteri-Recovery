package com.zeytindefteri.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * T4b ortak kasa testi: tests/patron_app/kasa.mjs çıktısı (web kasaHesap.js + anahtar.js ile üretilen şifreli
 * kasa-ornek.json) ile KasaModel'i sınar. Android ve web gün sonu rakamlarının kuruşuna kadar aynı olduğu doğrulanır.
 */
public final class KasaModelTest {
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
        String kisaAd = v.getString("kisa_ad");
        byte[] anahtar = FabrikaAnahtari.veriAnahtari(sir, kisaAd);

        JSONArray gunler = v.getJSONArray("gunler");
        JSONArray zincirBeklenen = v.getJSONArray("beklenen_zincir");
        List<KasaModel.GunVerisi> zincirGirdi = new ArrayList<>();
        KasaModel sonGun = null;

        for (int i = 0; i < gunler.length(); i++) {
            JSONObject g = gunler.getJSONObject(i);
            String gun = g.getString("gun");
            KasaModel m = KasaModel.kur(
                    gun,
                    g.getJSONObject("ham_kasa").toString(),
                    g.getJSONObject("ham_kapanis").toString(),
                    g.getJSONObject("ham_onceki").toString(),
                    anahtar,
                    kisaAd);
            bak(m != null, gun + ": model kurulur");
            JSONObject bt = g.getJSONObject("beklenen_toplam");
            JSONObject bg = bt.getJSONObject("giris");
            JSONObject bc = bt.getJSONObject("cikis");
            esit(bg.getLong("toplam"), m.toplam.giris.toplam, gun + ": giriş toplam");
            esit(bg.getLong("nakit"), m.toplam.giris.nakit, gun + ": giriş nakit");
            esit(bg.getLong("kart"), m.toplam.giris.kart, gun + ": giriş kart");
            esit(bg.getLong("havale"), m.toplam.giris.havale, gun + ": giriş havale");
            esit(bc.getLong("toplam"), m.toplam.cikis.toplam, gun + ": çıkış toplam");
            esit(bc.getLong("nakit"), m.toplam.cikis.nakit, gun + ": çıkış nakit");
            esit(bc.getLong("kart"), m.toplam.cikis.kart, gun + ": çıkış kart");
            esit(bc.getLong("havale"), m.toplam.cikis.havale, gun + ": çıkış havale");
            esit(bt.getLong("net"), m.toplam.net, gun + ": net");
            esit(bt.getInt("iptal"), m.toplam.iptal, gun + ": iptal sayısı");
            esit(bt.getInt("cozulemeyen"), m.toplam.cozulemeyen, gun + ": çözülemeyen sayısı");

            JSONArray bKat = bt.getJSONArray("kategoriler");
            List<KasaModel.KategoriToplam> katlar = KasaModel.kategoriListesi(m.toplam.kategoriler);
            esit(bKat.length(), katlar.size(), gun + ": kategori sayısı");
            for (int k = 0; k < bKat.length(); k++) {
                JSONObject bk = bKat.getJSONObject(k);
                esit(bk.getString("kategori"), katlar.get(k).kategori, gun + ": kategori anahtar " + k);
                esit(bk.getString("ad"), katlar.get(k).ad, gun + ": kategori ad " + k);
                esit(bk.getLong("kurus"), katlar.get(k).kurus, gun + ": kategori kuruş " + k);
            }

            JSONObject bz = zincirBeklenen.getJSONObject(i);
            bak(m.kapanis != null && !m.kapanis.cozulemedi, gun + ": kapanış çözülür");
            esit(bz.getLong("beklenen"), m.kapanis.beklenenKurus, gun + ": kapanış beklenen");
            esit(bz.getLong("sayilan"), m.kapanis.sayilanKurus, gun + ": kapanış sayılan");
            esit(bz.getLong("fark"), m.kapanis.farkKurus, gun + ": kapanış farkı");
            if (i > 0) {
                bak(m.devir != null && !m.devir.cozulemedi, gun + ": devir bulunur");
                esit(bz.getLong("devir"), m.devir.devir.longValue(), gun + ": devir önceki günün sayılan nakdi");
                esit(bz.getLong("beklenen"), m.tahminiNakit.longValue(), gun + ": tahmini kasadaki nakit");
            } else {
                esit(null, m.devir, "ilk gün önceki kapanış yok (devir null)");
                esit(null, m.tahminiNakit, "ilk gün devir yok → tahmini nakit null");
            }
            zincirGirdi.add(new KasaModel.GunVerisi(gun, m.hareketler, m.kapanis.sayilanKurus));
            sonGun = m;
        }

        // Devir zinciri web'le birebir.
        List<KasaModel.ZincirSatiri> zincir = KasaModel.devirZinciri(v.getLong("acilis_devri_kurus"), zincirGirdi);
        esit(zincirBeklenen.length(), zincir.size(), "zincir uzunluğu");
        for (int i = 0; i < zincir.size(); i++) {
            JSONObject bz = zincirBeklenen.getJSONObject(i);
            KasaModel.ZincirSatiri z = zincir.get(i);
            esit(bz.getString("gun"), z.gun, "zincir gün " + i);
            esit(bz.getLong("devir"), z.devir, "zincir devir " + i);
            esit(bz.getLong("nakitGiris"), z.nakitGiris, "zincir nakitGiris " + i);
            esit(bz.getLong("nakitCikis"), z.nakitCikis, "zincir nakitCikis " + i);
            esit(bz.getLong("beklenen"), z.beklenen, "zincir beklenen " + i);
            esit(bz.getLong("sayilan"), z.sayilan, "zincir sayilan " + i);
            esit(bz.getLong("fark"), z.fark, "zincir fark " + i);
        }

        // Son gün toplamları (kasa-ornek.json beklenen.son_gun_toplami).
        JSONObject sb = v.getJSONObject("son_gun_beklenen");
        esit(sb.getLong("net"), sonGun.toplam.net, "son gün net 945.000 kuruş (9.450 TL)");
        esit("9.450 TL", CariModel.tlYaz(sonGun.toplam.net), "son gün net TL biçimi");
        esit("−50 TL", KasaModel.farkYaz(sonGun.kapanis.farkKurus), "son gün fark biçimi −50 TL");
        esit("+20 TL", KasaModel.farkYaz(2000L), "artı fark biçimi");
        esit("0 TL", KasaModel.farkYaz(0L), "sıfır fark biçimi");

        // Filtreler (son gün; web KASA_FILTRELERI ile birebir).
        JSONObject fs = v.getJSONObject("filtre_sayilari");
        JSONObject fa = v.getJSONObject("filtre_adlari");
        esit(fa.length(), KasaModel.FILTRELER.length, "filtre sayısı web ile aynı (6)");
        for (String fk : KasaModel.FILTRELER) {
            esit(fs.getInt(fk), KasaModel.kasaSuz(sonGun.hareketler, fk).size(), "süzgeç " + fk);
            esit(fa.getString(fk), KasaModel.filtreAdi(fk), "süzgeç adı " + fk);
        }

        // Gün sınırı (05:00 / 06:00 / 00:00).
        JSONArray sinir = v.getJSONArray("gun_siniri");
        for (int i = 0; i < sinir.length(); i++) {
            JSONObject s = sinir.getJSONObject(i);
            long ms = Instant.parse(s.getString("an")).toEpochMilli();
            esit(s.getString("kasa_gunu"), KasaModel.kasaGunu(ms, s.getString("gun_baslangic")), s.getString("not"));
        }
        esit(Instant.parse("2026-12-05T02:00:00Z").toEpochMilli(), KasaModel.kasaGunuBasi("2026-12-05", "05:00"),
                "kasa günü 05:00 Türkiye'de başlar");
        esit("2026-11-30", KasaModel.gunKaydir("2026-12-01", -1), "gün geri (ay sonu)");
        esit("2026-03-01", KasaModel.gunKaydir("2026-02-28", 1), "gün ileri (Şubat)");

        // Üretici adı eşlemesi ve iptal satır metni.
        Map<Long, String> adlar = new HashMap<>();
        adlar.put(7L, "Hasan Çelik");
        KasaModel.SatirMetni cariSatir = KasaModel.satirMetni(sonGun.hareketler.get(0), adlar);
        esit("Cari tahsilat · Hasan Çelik", cariSatir.ana, "CARI satırında üretici adı");
        esit("otomatik (teslim)", cariSatir.alt, "CARI teslim alt yazısı");
        KasaModel.SatirMetni iptalSatir = KasaModel.satirMetni(sonGun.hareketler.get(5), adlar);
        bak(iptalSatir.alt.contains("iptal: yanlış girildi"), "iptal sebebi alt yazıda");

        // Çözülemeyen satır ve çözülemeyen önceki kapanış güvenliği.
        JSONObject sonHamKasa = new JSONObject(gunler.getJSONObject(3).getJSONObject("ham_kasa").toString());
        sonHamKasa.getJSONArray("hareketler").put(v.getJSONObject("bozuk_satir"));
        JSONObject bozukOnceki = new JSONObject();
        bozukOnceki.put("kapanislar", new JSONArray().put(v.getJSONObject("bozuk_kapanis")));
        KasaModel bozuklu = KasaModel.kur(sonGun.gun, sonHamKasa.toString(),
                gunler.getJSONObject(3).getJSONObject("ham_kapanis").toString(), bozukOnceki.toString(), anahtar, kisaAd);
        esit(1, bozuklu.toplam.cozulemeyen, "çözülemeyen satır sayılır, toplama girmez");
        esit(945000L, bozuklu.toplam.net, "çözülemeyen satır neti bozmaz");
        bak(bozuklu.devir != null && bozuklu.devir.cozulemedi, "çözülemeyen önceki kapanış atlanmaz");
        esit(null, bozuklu.tahminiNakit, "önceki kapanış çözülemezse tahmini nakit null");
        esit(2, bozuklu.cozulemeyen, "çözülemeyen toplam sayısı (satır + önceki kapanış)");

        // Parola yoksa hiçbir satır çözülmez.
        KasaModel anahtarsiz = KasaModel.kur(sonGun.gun, gunler.getJSONObject(3).getJSONObject("ham_kasa").toString(),
                gunler.getJSONObject(3).getJSONObject("ham_kapanis").toString(), null, null, kisaAd);
        esit(0L, anahtarsiz.toplam.net, "anahtar yoksa net 0 (sıfır sızıntı)");
        esit(5, anahtarsiz.toplam.cozulemeyen, "anahtar yoksa aktif satırlar çözülemedi sayılır");
        esit(1, anahtarsiz.toplam.iptal, "anahtar yoksa da iptal işareti sayılır");

        // Kuruş olmayan tutar (sayilirMi false) ve bozuk JSON.
        JSONObject ondalikMeta = new JSONObject("{\"id\":88,\"zaman\":1000,\"gun\":\"2026-12-05\",\"kaynak\":\"GIRIS\",\"iptal\":0,\"surum\":1,\"op_id\":\"x\"}");
        JSONObject ondalikIcerik = new JSONObject("{\"yon\":\"G\",\"kategori\":\"giris\",\"tutar_kurus\":1.5,\"sekil\":\"nakit\",\"aciklama\":\"x\"}");
        KasaModel.Hareket ondalikH = new KasaModel.Hareket(ondalikMeta, ondalikIcerik);
        esit(false, KasaModel.sayilirMi(ondalikH), "kuruş olmayan tutar (1.5) sayılmaz");
        esit(0L, KasaModel.gunToplami(Collections.singletonList(ondalikH)).giris.toplam, "ondalıklı kuruş toplama girmez");
        esit(null, KasaModel.kur("2026-12-05", "bozuk", null, null, anahtar, kisaAd), "bozuk kasa JSON → null");
        esit(null, KasaModel.kur("2026-12-05", null, null, null, anahtar, kisaAd), "null kasa JSON → null");

        // YD42 İş 1: kasa_acilis (dünden kalan para) — web kasaHesap.js gunDevriBul ile ortak vektörler.
        JSONObject acSen = v.getJSONObject("acilis_senaryolari");
        String acGun = acSen.getString("gun");
        String sonKasaStr = gunler.getJSONObject(3).getJSONObject("ham_kasa").toString();
        String sonKapStr = gunler.getJSONObject(3).getJSONObject("ham_kapanis").toString();
        String sonOncStr = gunler.getJSONObject(3).getJSONObject("ham_onceki").toString();
        esit("kasa_acilis|" + acGun, KasaModel.acilisOpu(acGun), "acilisOpu biçimi");

        JSONObject sVar = acSen.getJSONObject("acilis_var");
        KasaModel mAcVar = KasaModel.kur(acGun, sonKasaStr, sonKapStr, sonOncStr,
                sVar.getJSONObject("ham_acilis").toString(), anahtar, kisaAd);
        bak(mAcVar != null && mAcVar.acilis != null && !mAcVar.acilis.cozulemedi, "açılış kaydı çözülür");
        bak(mAcVar.devir != null && !mAcVar.devir.cozulemedi, "açılış varken devir çözülür");
        esit(sVar.getJSONObject("devir").getString("kaynak"), mAcVar.devir.kaynak, "açılış varken kaynak=acilis");
        esit(sVar.getJSONObject("devir").getLong("devir"), mAcVar.devir.devir.longValue(), "açılış devri önceki kapanışı ezer");
        esit(sVar.getLong("tahmini_nakit"), mAcVar.tahminiNakit.longValue(), "açılış devriyle tahmini nakit web ile aynı");
        esit(0, mAcVar.cozulemeyen, "açılış çözüldüğünde cozulemeyen 0");

        JSONObject sYok = acSen.getJSONObject("acilis_yok");
        KasaModel mAcYok = KasaModel.kur(acGun, sonKasaStr, sonKapStr, sonOncStr,
                sYok.getJSONObject("ham_acilis").toString(), anahtar, kisaAd);
        bak(mAcYok != null && mAcYok.acilis == null, "acilis:null iken acilis nesnesi null");
        bak(mAcYok.devir != null && !mAcYok.devir.cozulemedi, "açılış yokken önceki kapanış kullanılır");
        esit(sYok.getJSONObject("devir").getString("kaynak"), mAcYok.devir.kaynak, "açılış yokken kaynak=kapanis");
        esit(sYok.getJSONObject("devir").getLong("devir"), mAcYok.devir.devir.longValue(), "açılış yokken önceki kapanış devri");
        esit(sYok.getLong("tahmini_nakit"), mAcYok.tahminiNakit.longValue(), "açılış yokken tahmini nakit web ile aynı");

        JSONObject sBoz = acSen.getJSONObject("acilis_cozulemiyor");
        KasaModel mAcBoz = KasaModel.kur(acGun, sonKasaStr, sonKapStr, sonOncStr,
                sBoz.getJSONObject("ham_acilis").toString(), anahtar, kisaAd);
        bak(mAcBoz != null && mAcBoz.acilis != null && mAcBoz.acilis.cozulemedi, "bozuk açılış cozulemedi=true");
        bak(mAcBoz.devir != null && mAcBoz.devir.cozulemedi, "bozuk açılışta önceki kapanışa geçilmez");
        esit(sBoz.getJSONObject("devir").getString("kaynak"), mAcBoz.devir.kaynak, "bozuk açılışta kaynak=acilis");
        esit(null, mAcBoz.devir.devir, "bozuk açılışta devir null");
        esit(null, mAcBoz.tahminiNakit, "bozuk açılışta tahmini nakit null (devir bilinmiyor)");
        esit(1, mAcBoz.cozulemeyen, "bozuk açılış cozulemeyen sayımına girer");

        JSONObject sBaska = acSen.getJSONObject("acilis_baska_gun");
        KasaModel mAcBaska = KasaModel.kur(acGun, sonKasaStr, sonKapStr, sonOncStr,
                sBaska.getJSONObject("ham_acilis").toString(), anahtar, kisaAd);
        bak(mAcBaska != null && mAcBaska.devir != null, "başka güne ait açılışta önceki kapanış kullanılır");
        esit(sBaska.getJSONObject("devir").getString("kaynak"), mAcBaska.devir.kaynak, "başka gün açılış → kaynak=kapanis");
        esit(sBaska.getJSONObject("devir").getLong("devir"), mAcBaska.devir.devir.longValue(), "başka gün açılış → önceki kapanış devri");

        // Çevrimdışı KasaOnbellek paketinden (açılışlı ve eski biçimli) aynı sonuç alınır.
        String paketYeni = KasaOnbellek.paketle(acGun, sonKasaStr, sonKapStr, sonOncStr,
                sVar.getJSONObject("ham_acilis").toString(), 1700000000000L);
        KasaOnbellek.Paket okunanYeni = KasaOnbellek.paketOku(paketYeni);
        bak(okunanYeni != null, "çevrimdışı kasa paketi okunur");
        KasaModel mCevrimdisi = KasaModel.kur(okunanYeni.gun, okunanYeni.kasa, okunanYeni.kapanis,
                okunanYeni.onceki, okunanYeni.acilis, anahtar, kisaAd);
        esit(mAcVar.tahminiNakit, mCevrimdisi.tahminiNakit, "çevrimdışı önbellek çevrimiçi ile aynı nakdi verir");

        String eskiPaket = new JSONObject()
                .put("gun", acGun)
                .put("kasa", sonKasaStr)
                .put("kapanis", sonKapStr)
                .put("onceki", sonOncStr)
                .put("zaman", 1700000000000L)
                .toString();
        KasaOnbellek.Paket okunanEski = KasaOnbellek.paketOku(eskiPaket);
        bak(okunanEski != null && okunanEski.acilis == null, "eski biçimli paket (acilis yok) düşmeden okunur");
        KasaModel mEski = KasaModel.kur(okunanEski.gun, okunanEski.kasa, okunanEski.kapanis,
                okunanEski.onceki, okunanEski.acilis, anahtar, kisaAd);
        esit(mAcYok.tahminiNakit, mEski.tahminiNakit, "eski biçimli önbellek önceki kapanışla aynı nakdi verir");

        System.out.println("PASS " + gecen + "/" + toplam + " KasaModel (kasaHesap.js ile ortak veri)");
        if (gecen != toplam) {
            System.exit(1);
        }
    }
}
