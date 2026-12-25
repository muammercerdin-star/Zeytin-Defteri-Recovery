package com.zeytindefteri.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Patron Kokpiti'nin telefondaki deposu.
 * - "patron_kokpit": oturum çerezi ve fabrika sırrı, Android Keystore'da (AndroidKeyStore, AES/GCM) bu uygulama
 *   kullanıcısına özel takma adla üretilen anahtarla şifreli; ayrıca kısa ad, fabrika adı, kullanıcı adı.
 * - "patron_onbellek": son kokpit ve olay JSON'u, ham hâliyle (isimler şifreli) ve alındığı zamanla; Faz 3'te
 *   bildirilen son olay kimliği (aynı olay iki kez bildirilmez). T3b'de cari: /uretici ve /cari cevapları yine HAM
 *   (veri_sifreli) hâliyle, alındığı ve son tam yenilendiği zamanla. Çözülmüş isim, tutar ya da not diske hiç yazılmaz.
 * - Faz 3 bildirim ayarları ("patron_kokpit"): bildirim açık mı (varsayılan açık), gece de bildir (varsayılan açık)
 *   ve sunucuya kaydedilen FCM jetonu (kapatırken / çıkışta silmek için). Jeton bir cihaz tanımlayıcısıdır, loglanmaz.
 * İki tercih dosyası da Google yedeğine ve cihaz aktarımına girmez (res/xml/push_*_rules.xml).
 * Keystore kullanılamazsa sır ve çerez yalnız bu süreçte bellekte tutulur (diske düz yazılmaz).
 * Hiçbir değer loglanmaz.
 */
final class PatronDepo {

    static final String PREF = "patron_kokpit";
    static final String ONBELLEK = "patron_onbellek";
    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String TAKMA_AD_ONEKI = "zd_patron_kokpit_";
    private static final String K_CEREZ = "cerez";
    private static final String K_SIR = "sir";
    private static final String K_KISA_AD = "kisa_ad";
    private static final String K_FABRIKA = "fabrika_ad";
    private static final String K_KULLANICI = "kullanici_adi";
    private static final String K_ATLA = "parola_atla";
    private static final String K_KOKPIT = "kokpit_json";
    private static final String K_KOKPIT_ZAMAN = "kokpit_zaman";
    private static final String K_OLAY = "olay_json";
    private static final String K_OLAY_ZAMAN = "olay_zaman";
    private static final String K_SON_BILDIRILEN = "son_bildirilen_olay";
    private static final String K_URETICI = "uretici_json";
    private static final String K_CARI = "cari_json";
    private static final String K_CARI_ZAMAN = "cari_zaman";
    private static final String K_CARI_TAM = "cari_tam_zaman";
    private static final String K_BILDIRIM = "bildirim_acik";
    private static final String K_GECE = "bildirim_gece";
    private static final String K_FCM = "bildirim_fcm";
    private static final String K_BAKIM = "bakim_json";
    private static final String K_BAKIM_ZAMAN = "bakim_zaman";
    private static final String K_STOK_DEPO = "stok_depo_json";
    private static final String K_STOK_AMBALAJ = "stok_ambalaj_json";
    private static final String K_STOK_PIRINA = "stok_pirina_json";
    private static final String K_STOK_ZAMAN = "stok_zaman";
    private static final String K_KASA_BUGUN_GUN = "kasa_bugun_gun";
    private static final String K_KASA_BUGUN = "kasa_bugun_json";
    private static final String K_KASA_BUGUN_KAPANIS = "kasa_bugun_kapanis_json";
    private static final String K_KASA_BUGUN_ONCEKI = "kasa_bugun_onceki_json";
    private static final String K_KASA_BUGUN_ACILIS = "kasa_bugun_acilis_json";
    private static final String K_KASA_BUGUN_PAKET = "kasa_bugun_paket_json";
    private static final String K_KASA_BUGUN_ZAMAN = "kasa_bugun_zaman";
    private static final String K_KASA_GUN = "kasa_secili_gun";
    private static final String K_KASA = "kasa_secili_json";
    private static final String K_KASA_KAPANIS = "kasa_secili_kapanis_json";
    private static final String K_KASA_ONCEKI = "kasa_secili_onceki_json";
    private static final String K_KASA_ACILIS = "kasa_secili_acilis_json";
    private static final String K_KASA_PAKET = "kasa_secili_paket_json";
    private static final String K_KASA_ZAMAN = "kasa_secili_zaman";
    private static final String K_RAPOR_DONEM = "rapor_donem";
    private static final String K_RAPOR_JSON = "rapor_json";
    private static final String K_RAPOR_KASA = "rapor_kasa_json";
    private static final String K_RAPOR_DEPO = "rapor_depo_json";
    private static final String K_RAPOR_PIRINA = "rapor_pirina_json";
    private static final String K_RAPOR_ZAMAN = "rapor_zaman";

    /** Keystore yoksa yedek: yalnız bu süreçte bellekte. */
    private static volatile String bellekCerez;
    private static volatile byte[] bellekSir;

    private final Context c;
    private final String takmaAd;

    PatronDepo(Context context) {
        c = context.getApplicationContext();
        takmaAd = TAKMA_AD_ONEKI + kullaniciEki(new SessionManager(context).getUserUid());
    }

    /** Önbellekteki ham JSON ve alındığı zaman. */
    static final class Onbellek {
        final String json;
        final long zaman;

        Onbellek(String json, long zaman) {
            this.json = json;
            this.zaman = zaman;
        }
    }

    // ------------------------------------------------------------------ oturum

    void oturumKaydet(String cerez, PatronYanit.Giris g) {
        String eskiKisaAd = kisaAd();
        if (eskiKisaAd != null && !eskiKisaAd.equals(g.kisaAd)) {
            // Başka fabrikaya giriş: eski fabrikanın sırrı ve önbelleği kalmasın.
            sirSil();
            onbellekSil();
        }
        sifreliYaz(K_CEREZ, cerez.getBytes(StandardCharsets.UTF_8));
        bellekCerez = cerez;
        prefs().edit()
                .putString(K_KISA_AD, g.kisaAd)
                .putString(K_FABRIKA, g.fabrikaAd)
                .putString(K_KULLANICI, g.kullaniciAdi)
                .apply();
    }

    boolean oturumVar() {
        return cerez() != null;
    }

    String cerez() {
        byte[] b = sifreliOku(K_CEREZ);
        if (b == null) {
            return bellekCerez;
        }
        String s = new String(b, StandardCharsets.UTF_8);
        Arrays.fill(b, (byte) 0);
        return s;
    }

    void cerezSil() {
        bellekCerez = null;
        prefs().edit().remove(K_CEREZ).apply();
    }

    String kisaAd() {
        return prefs().getString(K_KISA_AD, null);
    }

    String fabrikaAd() {
        return prefs().getString(K_FABRIKA, "");
    }

    String kullaniciAdi() {
        return prefs().getString(K_KULLANICI, "");
    }

    // ------------------------------------------------------------------ fabrika sırrı

    /** Doğrulanmış sırrı saklar (iz eşleşmesinden sonra çağrılır). Keystore yoksa false (yalnız bellekte). */
    boolean sirKaydet(byte[] sir) {
        bellekSir = sir.clone();
        boolean kalici = sifreliYaz(K_SIR, sir);
        prefs().edit().putBoolean(K_ATLA, false).apply();
        return kalici;
    }

    /** Sır (20 bayt) ya da null. Çağıran işi bitince Arrays.fill ile sıfırlayabilir. */
    byte[] sir() {
        byte[] b = sifreliOku(K_SIR);
        if (b != null && b.length == FabrikaAnahtari.SIR_BAYT) {
            return b;
        }
        byte[] m = bellekSir;
        return m == null ? null : m.clone();
    }

    void sirSil() {
        byte[] m = bellekSir;
        if (m != null) {
            Arrays.fill(m, (byte) 0);
        }
        bellekSir = null;
        prefs().edit().remove(K_SIR).apply();
    }

    /** "Şimdilik atla" seçildi mi (isimler kodla görünür). */
    boolean parolaAtlandi() {
        return prefs().getBoolean(K_ATLA, false);
    }

    void parolaAtla(boolean atla) {
        prefs().edit().putBoolean(K_ATLA, atla).apply();
    }

    // ------------------------------------------------------------------ önbellek (ham JSON, isimler şifreli)

    void kokpitOnbellekYaz(String json, long zaman) {
        onbellek().edit().putString(K_KOKPIT, json).putLong(K_KOKPIT_ZAMAN, zaman).apply();
    }

    Onbellek kokpitOnbellek() {
        String j = onbellek().getString(K_KOKPIT, null);
        return j == null ? null : new Onbellek(j, onbellek().getLong(K_KOKPIT_ZAMAN, 0));
    }

    void olayOnbellekYaz(String json, long zaman) {
        onbellek().edit().putString(K_OLAY, json).putLong(K_OLAY_ZAMAN, zaman).apply();
    }

    Onbellek olayOnbellek() {
        String j = onbellek().getString(K_OLAY, null);
        return j == null ? null : new Onbellek(j, onbellek().getLong(K_OLAY_ZAMAN, 0));
    }

    void bakimOnbellekYaz(String json, long zaman) {
        onbellek().edit().putString(K_BAKIM, json).putLong(K_BAKIM_ZAMAN, zaman).apply();
    }

    Onbellek bakimOnbellek() {
        String j = onbellek().getString(K_BAKIM, null);
        return j == null ? null : new Onbellek(j, onbellek().getLong(K_BAKIM_ZAMAN, 0));
    }

    static final class StokKayit {
        final String depo;
        final String ambalaj;
        final String pirina;
        final long zaman;

        StokKayit(String depo, String ambalaj, String pirina, long zaman) {
            this.depo = depo;
            this.ambalaj = ambalaj;
            this.pirina = pirina;
            this.zaman = zaman;
        }
    }

    void stokOnbellekYaz(String depoJson, String ambalajJson, String pirinaJson, long zaman) {
        if (depoJson == null) {
            return;
        }
        onbellek().edit()
                .putString(K_STOK_DEPO, depoJson)
                .putString(K_STOK_AMBALAJ, ambalajJson)
                .putString(K_STOK_PIRINA, pirinaJson)
                .putLong(K_STOK_ZAMAN, zaman)
                .apply();
    }

    StokKayit stokOnbellek() {
        String d = onbellek().getString(K_STOK_DEPO, null);
        if (d == null) {
            return null;
        }
        return new StokKayit(d, onbellek().getString(K_STOK_AMBALAJ, null),
                onbellek().getString(K_STOK_PIRINA, null), onbellek().getLong(K_STOK_ZAMAN, 0L));
    }

    void stokOnbellekSil() {
        onbellek().edit()
                .remove(K_STOK_DEPO).remove(K_STOK_AMBALAJ)
                .remove(K_STOK_PIRINA).remove(K_STOK_ZAMAN).apply();
    }

    /** T9 rapor önbelleği: yalnız ham sunucu JSON'ları (kasa/cari tutarları şifreli). */
    static final class RaporKayit {
        final String donem;
        final String rapor;
        final String kasa;
        final String depo;
        final String pirina;
        final long zaman;

        RaporKayit(String donem, String rapor, String kasa, String depo, String pirina, long zaman) {
            this.donem = donem;
            this.rapor = rapor;
            this.kasa = kasa;
            this.depo = depo;
            this.pirina = pirina;
            this.zaman = zaman;
        }
    }

    private static final String[] RAPOR_DONEM_ANAHTARLARI = {
            "gun", "dun", "hafta", "buay", "gecenay", "ay", "sezon"
    };

    void raporOnbellekYaz(String donem, String raporJson, String kasaJson, String depoJson,
            String pirinaJson, long zaman) {
        if (donem == null || !donem.matches("[a-z]+") || raporJson == null) {
            return;
        }
        String onEk = "rapor_" + donem + "_";
        onbellek().edit()
                .putString(onEk + "json", raporJson)
                .putString(onEk + "kasa", kasaJson)
                .putString(onEk + "depo", depoJson)
                .putString(onEk + "pirina", pirinaJson)
                .putLong(onEk + "zaman", zaman)
                // Eski biçimli tek kayıt artık yazılmaz; aynı veri iki kez saklanmasın.
                .remove(K_RAPOR_DONEM)
                .remove(K_RAPOR_JSON)
                .remove(K_RAPOR_KASA)
                .remove(K_RAPOR_DEPO)
                .remove(K_RAPOR_PIRINA)
                .remove(K_RAPOR_ZAMAN)
                .apply();
    }

    RaporKayit raporOnbellek(String donem) {
        if (donem == null || !donem.matches("[a-z]+")) {
            return null;
        }
        String onEk = "rapor_" + donem + "_";
        String rapor = onbellek().getString(onEk + "json", null);
        if (rapor != null) {
            return new RaporKayit(
                    donem,
                    rapor,
                    onbellek().getString(onEk + "kasa", null),
                    onbellek().getString(onEk + "depo", null),
                    onbellek().getString(onEk + "pirina", null),
                    onbellek().getLong(onEk + "zaman", 0L)
            );
        }
        String kayitli = onbellek().getString(K_RAPOR_DONEM, null);
        if (!donem.equals(kayitli)) {
            return null;
        }
        String eskiRapor = onbellek().getString(K_RAPOR_JSON, null);
        if (eskiRapor == null) {
            return null;
        }
        return new RaporKayit(
                kayitli,
                eskiRapor,
                onbellek().getString(K_RAPOR_KASA, null),
                onbellek().getString(K_RAPOR_DEPO, null),
                onbellek().getString(K_RAPOR_PIRINA, null),
                onbellek().getLong(K_RAPOR_ZAMAN, 0L)
        );
    }

    void raporOnbellekSil() {
        SharedPreferences.Editor ed = onbellek().edit()
                .remove(K_RAPOR_DONEM)
                .remove(K_RAPOR_JSON)
                .remove(K_RAPOR_KASA)
                .remove(K_RAPOR_DEPO)
                .remove(K_RAPOR_PIRINA)
                .remove(K_RAPOR_ZAMAN);
        for (String d : RAPOR_DONEM_ANAHTARLARI) {
            String onEk = "rapor_" + d + "_";
            ed.remove(onEk + "json")
                    .remove(onEk + "kasa")
                    .remove(onEk + "depo")
                    .remove(onEk + "pirina")
                    .remove(onEk + "zaman");
        }
        ed.apply();
    }

    /** Cari önbelleği (T3b): ham üretici ve hareket JSON'u (şifreli), son alım ve son tam yenileme zamanı. */
    static final class CariKayit {
        final String uretici;
        final String cari;
        final long zaman;
        final long tamZaman;

        CariKayit(String uretici, String cari, long zaman, long tamZaman) {
            this.uretici = uretici;
            this.cari = cari;
            this.zaman = zaman;
            this.tamZaman = tamZaman;
        }
    }

    /** Ham (şifreli) üretici ve cari cevaplarını yazar; çözülmüş veri buraya gelmez. */
    void cariOnbellekYaz(String ureticiJson, String cariJson, long zaman, long tamZaman) {
        onbellek().edit()
                .putString(K_URETICI, ureticiJson)
                .putString(K_CARI, cariJson)
                .putLong(K_CARI_ZAMAN, zaman)
                .putLong(K_CARI_TAM, tamZaman)
                .apply();
    }

    CariKayit cariOnbellek() {
        String u = onbellek().getString(K_URETICI, null);
        String h = onbellek().getString(K_CARI, null);
        if (u == null || h == null) {
            return null;
        }
        long zaman = onbellek().getLong(K_CARI_ZAMAN, 0);
        long tam = onbellek().getLong(K_CARI_TAM, 0);
        return new CariKayit(u, h, zaman, tam);
    }

    /** Kasa kapatılınca cari önbelleği silinir (şifreli de olsa gereksiz veri telefonda kalmaz). */
    void cariOnbellekSil() {
        onbellek().edit()
                .remove(K_URETICI)
                .remove(K_CARI)
                .remove(K_CARI_ZAMAN)
                .remove(K_CARI_TAM)
                .apply();
    }

    /** Kasa önbelleği (T4b/YD42): seçili ya da bugünkü günün ham şifreli /kasa, /gun-kapanis ve /kasa-acilis JSON'ları. */
    static final class KasaKayit {
        final String gun;
        final String kasa;
        final String kapanis;
        final String onceki;
        final String acilis;
        final long zaman;

        KasaKayit(String gun, String kasa, String kapanis, String onceki, long zaman) {
            this(gun, kasa, kapanis, onceki, null, zaman);
        }

        KasaKayit(String gun, String kasa, String kapanis, String onceki, String acilis, long zaman) {
            this.gun = gun;
            this.kasa = kasa;
            this.kapanis = kapanis;
            this.onceki = onceki;
            this.acilis = acilis;
            this.zaman = zaman;
        }
    }

    /** Ham (şifreli) kasa ve kapanış cevaplarını yazar; çözülmüş veri buraya gelmez. */
    void kasaOnbellekYaz(String gun, String kasaJson, String kapanisJson, String oncekiJson, long zaman, boolean bugunMu) {
        kasaOnbellekYaz(gun, kasaJson, kapanisJson, oncekiJson, null, zaman, bugunMu);
    }

    /** Ham (şifreli) kasa, kapanış ve açılış devri cevaplarını yazar; çözülmüş veri buraya gelmez. */
    void kasaOnbellekYaz(String gun, String kasaJson, String kapanisJson, String oncekiJson,
            String acilisJson, long zaman, boolean bugunMu) {
        if (gun == null || kasaJson == null) {
            return;
        }
        String paket = KasaOnbellek.paketle(gun, kasaJson, kapanisJson, oncekiJson, acilisJson, zaman);
        SharedPreferences.Editor ed = onbellek().edit();
        if (paket == null) {
            return;
        }
        // Bir gün tek pakette durur; eski biçimli ayrı alanlar yalnız okunur, yeni kayıtta silinir.
        if (bugunMu) {
            ed.putString(K_KASA_BUGUN_PAKET, paket)
                    .remove(K_KASA_BUGUN_GUN)
                    .remove(K_KASA_BUGUN)
                    .remove(K_KASA_BUGUN_KAPANIS)
                    .remove(K_KASA_BUGUN_ONCEKI)
                    .remove(K_KASA_BUGUN_ACILIS)
                    .remove(K_KASA_BUGUN_ZAMAN);
        } else {
            ed.putString(K_KASA_PAKET, paket)
                    .remove(K_KASA_GUN)
                    .remove(K_KASA)
                    .remove(K_KASA_KAPANIS)
                    .remove(K_KASA_ONCEKI)
                    .remove(K_KASA_ACILIS)
                    .remove(K_KASA_ZAMAN);
        }
        ed.apply();
    }

    /** Verilen gün için ham kasa önbelleği; yoksa null. Eski biçimli (acilis alansız) kayıtları da okur. */
    KasaKayit kasaOnbellek(String gun) {
        if (gun == null) {
            return null;
        }
        KasaKayit bugunKayit = kasaPaketOku(K_KASA_BUGUN_PAKET, gun);
        if (bugunKayit != null) {
            return bugunKayit;
        }
        String bugun = onbellek().getString(K_KASA_BUGUN_GUN, null);
        if (gun.equals(bugun)) {
            String k = onbellek().getString(K_KASA_BUGUN, null);
            if (k != null) {
                return new KasaKayit(
                        gun,
                        k,
                        onbellek().getString(K_KASA_BUGUN_KAPANIS, null),
                        onbellek().getString(K_KASA_BUGUN_ONCEKI, null),
                        onbellek().getString(K_KASA_BUGUN_ACILIS, null),
                        onbellek().getLong(K_KASA_BUGUN_ZAMAN, 0L)
                );
            }
        }
        KasaKayit seciliKayit = kasaPaketOku(K_KASA_PAKET, gun);
        if (seciliKayit != null) {
            return seciliKayit;
        }
        String secili = onbellek().getString(K_KASA_GUN, null);
        if (gun.equals(secili)) {
            String k = onbellek().getString(K_KASA, null);
            if (k != null) {
                return new KasaKayit(
                        gun,
                        k,
                        onbellek().getString(K_KASA_KAPANIS, null),
                        onbellek().getString(K_KASA_ONCEKI, null),
                        onbellek().getString(K_KASA_ACILIS, null),
                        onbellek().getLong(K_KASA_ZAMAN, 0L)
                );
            }
        }
        return null;
    }

    private KasaKayit kasaPaketOku(String anahtar, String gun) {
        String ham = onbellek().getString(anahtar, null);
        KasaOnbellek.Paket p = KasaOnbellek.paketOku(ham);
        if (p == null || !gun.equals(p.gun)) {
            return null;
        }
        return new KasaKayit(p.gun, p.kasa, p.kapanis, p.onceki, p.acilis, p.zaman);
    }

    /** Kasa kapatılınca kasa önbelleği de silinir. */
    void kasaOnbellekSil() {
        onbellek().edit()
                .remove(K_KASA_BUGUN_GUN)
                .remove(K_KASA_BUGUN)
                .remove(K_KASA_BUGUN_KAPANIS)
                .remove(K_KASA_BUGUN_ONCEKI)
                .remove(K_KASA_BUGUN_ACILIS)
                .remove(K_KASA_BUGUN_PAKET)
                .remove(K_KASA_BUGUN_ZAMAN)
                .remove(K_KASA_GUN)
                .remove(K_KASA)
                .remove(K_KASA_KAPANIS)
                .remove(K_KASA_ONCEKI)
                .remove(K_KASA_ACILIS)
                .remove(K_KASA_PAKET)
                .remove(K_KASA_ZAMAN)
                .apply();
    }

    // ------------------------------------------------------------------ bildirim (Faz 3)

    /** Bildirilen son olay kimliği; hiç bildirilmediyse 0. */
    long sonBildirilen() {
        return onbellek().getLong(K_SON_BILDIRILEN, 0);
    }

    /** Bildirilen son olay kimliği yalnız ileri gider. */
    void sonBildirilenYaz(long id) {
        if (id <= sonBildirilen()) {
            return;
        }
        onbellek().edit().putLong(K_SON_BILDIRILEN, id).commit();
    }

    /** Bildirimler açık mı (varsayılan açık; Android 13+ izni ayrıca gerekir). */
    boolean bildirimAcik() {
        return prefs().getBoolean(K_BILDIRIM, true);
    }

    void bildirimAcikYaz(boolean acik) {
        prefs().edit().putBoolean(K_BILDIRIM, acik).apply();
    }

    /** Gece de bildir (22:00–05:00); varsayılan açık. */
    boolean geceBildir() {
        return prefs().getBoolean(K_GECE, true);
    }

    void geceBildirYaz(boolean gece) {
        prefs().edit().putBoolean(K_GECE, gece).apply();
    }

    /** Sunucuya kaydedilen FCM jetonu; yoksa null. */
    String kayitliFcm() {
        return prefs().getString(K_FCM, null);
    }

    void kayitliFcmYaz(String fcm) {
        if (fcm == null) {
            prefs().edit().remove(K_FCM).apply();
            return;
        }
        prefs().edit().putString(K_FCM, fcm).apply();
    }

    void onbellekSil() {
        onbellek().edit().clear().apply();
    }

    /** Çıkış: çerez, sır, önbellek ve Keystore anahtarı silinir. */
    void cikis() {
        bellekCerez = null;
        sirSil();
        prefs().edit().clear().commit();
        onbellek().edit().clear().commit();
        try {
            KeyStore ks = KeyStore.getInstance(KEYSTORE);
            ks.load(null);
            if (ks.containsAlias(takmaAd)) {
                ks.deleteEntry(takmaAd);
            }
        } catch (Exception e) {
            // Anahtar silinemese de şifreli veriler silindi; anahtar tek başına bir şey açmaz.
            return;
        }
    }

    // ------------------------------------------------------------------ Keystore

    private boolean sifreliYaz(String anahtarAdi, byte[] acik) {
        try {
            Cipher c1 = Cipher.getInstance("AES/GCM/NoPadding");
            c1.init(Cipher.ENCRYPT_MODE, anahtar());
            byte[] iv = c1.getIV();
            byte[] sifreli = c1.doFinal(acik);
            String deger = SifreliMetin.b64u(iv) + "." + SifreliMetin.b64u(sifreli);
            prefs().edit().putString(anahtarAdi, deger).apply();
            return true;
        } catch (Exception e) {
            prefs().edit().remove(anahtarAdi).apply();
            return false;
        }
    }

    private byte[] sifreliOku(String anahtarAdi) {
        String deger = prefs().getString(anahtarAdi, null);
        if (deger == null) {
            return null;
        }
        int nokta = deger.indexOf('.');
        if (nokta <= 0) {
            return null;
        }
        byte[] iv = SifreliMetin.b64uCoz(deger.substring(0, nokta));
        byte[] sifreli = SifreliMetin.b64uCoz(deger.substring(nokta + 1));
        if (iv == null || sifreli == null) {
            return null;
        }
        try {
            KeyStore ks = KeyStore.getInstance(KEYSTORE);
            ks.load(null);
            if (!ks.containsAlias(takmaAd)) {
                return null;
            }
            SecretKey k = (SecretKey) ks.getKey(takmaAd, null);
            Cipher c1 = Cipher.getInstance("AES/GCM/NoPadding");
            c1.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, iv));
            return c1.doFinal(sifreli);
        } catch (Exception e) {
            return null;
        }
    }

    private SecretKey anahtar() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE);
        ks.load(null);
        if (ks.containsAlias(takmaAd)) {
            return (SecretKey) ks.getKey(takmaAd, null);
        }
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(takmaAd,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
        g.init(spec);
        return g.generateKey();
    }

    /** Takma ad uygulama kullanıcısına özel; kimlik açık yazılmaz (SHA-256'nın ilk 8 baytı). */
    static String kullaniciEki(String uid) {
        if (uid == null || uid.isEmpty()) {
            return "yerel";
        }
        byte[] ozet = TezgahWebCrypto.sha256(uid.getBytes(StandardCharsets.UTF_8));
        return SifreliMetin.b64u(Arrays.copyOf(ozet, 8));
    }

    private SharedPreferences prefs() {
        return c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }

    private SharedPreferences onbellek() {
        return c.getSharedPreferences(ONBELLEK, Context.MODE_PRIVATE);
    }
}
