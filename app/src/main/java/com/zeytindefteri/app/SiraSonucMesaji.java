package com.zeytindefteri.app;

/**
 * "Yağın hazır" mesajı, TELEFONDA kurulur (saf; host testli). Sunucu bildirimi yalnız boş bir sinyaldir: isim,
 * kilo ve litre Google'dan geçmez. Uygulama litreyi kendi HTTPS bağlantısıyla çeker, ismi telefondaki hesap
 * adından alır ve bu metni yazar.
 *
 * Örnek:
 *   Sayın M. Çerdin,
 *   1 Aralık 2026 tarihli sıkımınız tamamlandı. 718 kg zeytininizden 153 litre yağınız çıktı
 *   (1 litre için 4,7 kg zeytin). Bereketli olsun. Yağınızı teslim almaya gelebilirsiniz.
 *   — Ortahan Zeytin Yağı Fabrikası
 *
 * Fabrika hak yağı alıyorsa ve asit yazdıysa (sıkım fişindeki gibi) araya eklenir:
 *   "… yağınız çıktı (1 kg yağ için 5 kg zeytin). Hak yağı 10,34 kg, size kalan 93,01 kg. Asit 0,2. Bereketli…"
 */
final class SiraSonucMesaji {

    static final String[] AYLAR = {
        "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
        "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
    };

    private SiraSonucMesaji() {
    }

    /** 1 Aralık 2026 (ay 1–12). */
    static String tarih(int gun, int ay, int yil) {
        if (ay < 1 || ay > 12) {
            return "";
        }
        return gun + " " + AYLAR[ay - 1] + " " + yil;
    }

    /** Bildirim başlığı. */
    static String baslik(SiraDurumu d) {
        if (d.fabrika.isEmpty()) {
            return "Yağın hazır";
        }
        return "Yağın hazır · " + d.fabrika;
    }

    /** "1 litre için" ya da (kg birimli fabrikada) "1 kg yağ için". */
    static String birimIcin(SiraDurumu d) {
        return d.kgBirimi() ? "1 kg yağ için" : "1 litre için";
    }

    /** "Hak yağı 10,34 kg, size kalan 93,01 kg. Asit 0,2. " (yazılmayanlar atlanır; hiçbiri yoksa boş). */
    static String sonucEki(SiraDurumu d) {
        StringBuilder b = new StringBuilder();
        if (!d.kalanMetni().isEmpty()) {
            b.append("Hak yağı ").append(d.hakMetni()).append(", size kalan ").append(d.kalanMetni()).append(". ");
        }
        if (!d.asitMetni().isEmpty()) {
            b.append("Asit ").append(d.asitMetni()).append(". ");
        }
        if (!d.ucretMetni().isEmpty()) {
            b.append("Sıkım ücreti ").append(d.ucretMetni()).append(" (").append(d.ucretAyrinti()).append("). ");
        }
        return b.toString();
    }

    /** Bildirimin kapalı (tek satır) hâli: "153 litre yağın çıktı · 1 litre için 4,7 kg" (+ " · kalan …"). */
    static String kisa(SiraDurumu d) {
        if (d.yagMetni().isEmpty()) {
            return "";
        }
        String s = d.yagMetni() + " yağın çıktı";
        if (d.kg > 0 && d.yagKg != null && d.yagKg > 0) {
            s = s + " · " + birimIcin(d) + " " + SiraDurumu.ondalik(d.kg / d.yagKg) + " kg";
        }
        if (!d.kalanMetni().isEmpty()) {
            s = s + " · kalan " + d.kalanMetni();
        }
        return s;
    }

    /**
     * Sesli okunacak hâli (TextToSpeech): kısaltma yok ("kg" yerine "kilo"), satır yerine nokta, imza cümle olarak.
     * Yağ yazılmadıysa boş.
     */
    static String sesli(String ad, String tarih, SiraDurumu d) {
        if (d.yagMetni().isEmpty()) {
            return "";
        }
        StringBuilder b = new StringBuilder();
        String temizAd = ad == null ? "" : ad.trim();
        if (temizAd.isEmpty()) {
            b.append("Merhaba. ");
        } else {
            b.append("Sayın ").append(temizAd).append(". ");
        }
        if (tarih == null || tarih.isEmpty()) {
            b.append("Sıkımınız tamamlandı. ");
        } else {
            b.append(tarih).append(" tarihli sıkımınız tamamlandı. ");
        }
        if (d.kg > 0) {
            b.append(SiraDurumu.binlik(Math.round(d.kg))).append(" kilo zeytininizden ");
        }
        b.append(kiloOku(d.yagMetni())).append(" yağınız çıktı. ");
        if (d.kg > 0 && d.yagKg != null && d.yagKg > 0) {
            b.append(d.kgBirimi() ? "Bir kilo yağ için " : "Bir litre için ")
                    .append(SiraDurumu.ondalik(d.kg / d.yagKg)).append(" kilo zeytin. ");
        }
        if (!d.kalanMetni().isEmpty()) {
            b.append("Hak yağı ").append(kiloOku(d.hakMetni())).append(". Size kalan ")
                    .append(kiloOku(d.kalanMetni())).append(". ");
        }
        if (!d.asitMetni().isEmpty()) {
            b.append("Asit ").append(d.asitMetni()).append(". ");
        }
        if (!d.ucretMetni().isEmpty()) {
            b.append("Sıkım ücreti ").append(d.ucretMetni().replace(" TL", " lira")).append(". ");
        }
        b.append("Bereketli olsun. Yağınızı teslim almaya gelebilirsiniz.");
        if (!d.fabrika.isEmpty()) {
            b.append(" ").append(d.fabrika).append(".");
        }
        return b.toString();
    }

    /**
     * Okunsun mu: çiftçi bu sıranın sesli takibini kapatmadıysa ve telefon TAM SESSİZDE ya da "Rahatsız Etmeyin"de
     * değilse. Titreşimde okunur (sesli takip anonsları da titreşimde konuşur; çiftçi yağını kaçırmasın).
     */
    static boolean okunsunMu(boolean kullaniciKapatti, boolean tamSessiz, boolean rahatsizEtmeyin) {
        return !kullaniciKapatti && !tamSessiz && !rahatsizEtmeyin;
    }

    /** Sesli okumada "kg" kısaltması "kilo" okunur. */
    static String kiloOku(String s) {
        return s.replace(" kg", " kilo");
    }

    /** Tam metin; yağ yazılmadıysa boş. ad boşsa "Merhaba," ile başlar. */
    static String metin(String ad, String tarih, SiraDurumu d) {
        if (d.yagMetni().isEmpty()) {
            return "";
        }
        StringBuilder b = new StringBuilder();
        String temizAd = ad == null ? "" : ad.trim();
        if (temizAd.isEmpty()) {
            b.append("Merhaba,\n");
        } else {
            b.append("Sayın ").append(temizAd).append(",\n");
        }
        if (tarih == null || tarih.isEmpty()) {
            b.append("Sıkımınız tamamlandı. ");
        } else {
            b.append(tarih).append(" tarihli sıkımınız tamamlandı. ");
        }
        if (d.kg > 0) {
            b.append(SiraDurumu.binlik(Math.round(d.kg))).append(" kg zeytininizden ");
        }
        b.append(d.yagMetni()).append(" yağınız çıktı");
        if (d.kg > 0 && d.yagKg != null && d.yagKg > 0) {
            b.append(" (").append(birimIcin(d)).append(" ").append(SiraDurumu.ondalik(d.kg / d.yagKg)).append(" kg zeytin)");
        }
        b.append(". ").append(sonucEki(d));
        b.append("Bereketli olsun. Yağınızı teslim almaya gelebilirsiniz.");
        if (!d.fabrika.isEmpty()) {
            b.append("\n— ").append(d.fabrika);
        }
        return b.toString();
    }
}
