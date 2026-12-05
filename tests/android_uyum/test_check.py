#!/usr/bin/env python3
"""check.py'nin kendi testi: geçici dosyalarla. Rastgelelik yok; app/** dosyalarına dokunulmaz."""
import contextlib
import io
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check  # noqa: E402

n = 0
bad = 0


def esit(a, b, mesaj):
    global n, bad
    n += 1
    if a != b:
        bad += 1
        print("FAIL %s: %r beklenen %r" % (mesaj, a, b))


def sessiz_main(argv):
    """check.main'i çıktısını yutarak çalıştırır (yalnız çıkış kodu sınanır)."""
    with contextlib.redirect_stdout(io.StringIO()):
        return check.main(argv)


def kurallar(kaynak, java_time=True):
    return [k for _, k in check.tara_metin(kaynak, java_time)]


BOZUK = '''package com.zeytindefteri.app;
import java.util.regex.Pattern;
final class Bozuk {
    private static final Pattern BOSLUK = Pattern.compile("(?U)\\\\s+");
}
'''
esit(kurallar(BOZUK), ["regex-unicode"], "kasıtlı bozuk örnek: (?U) yakalanır")
esit(kurallar('Pattern p = Pattern.compile("(?iU)[a-z]+");'), ["regex-unicode"], "(?iU) de yakalanır")
esit(kurallar('Pattern p = Pattern.compile("\\\\w+", Pattern.UNICODE_CHARACTER_CLASS);'), ["regex-unicode"], "UNICODE_CHARACTER_CLASS yakalanır")
esit(kurallar('// Android regex "(?U)" desteklemez\nint a = 1;'), [], "yorumdaki (?U) atlanır")
esit(kurallar('/* List.of(1) ve "(?U)" */ int a = 1;'), [], "blok yorum atlanır")
esit(kurallar('String m = "Android regex (?U) bayrağını desteklemez";'), [], "açıklama dizesindeki (?U) atlanır")
esit(kurallar('String m = "List.of ve strip() kullanma";'), [], "dize içindeki API adları atlanır")
esit(kurallar('Pattern p = Pattern.compile("(?U)\\\\s+"); // android-uyum: izinli (test)'), [], "izin işareti bulguyu düşürür")
esit(kurallar('List<String> x = List.of("a");'), ["java9-koleksiyon"], "List.of yakalanır")
esit(kurallar('Map<String, Integer> m = Map.of("a", 1);'), ["java9-koleksiyon"], "Map.of yakalanır")
esit(kurallar('Object e = Map.entry("a", 1);'), ["java9-koleksiyon"], "Map.entry yakalanır")
esit(kurallar('Set<String> s = Set.of();'), ["java9-koleksiyon"], "Set.of yakalanır")
esit(kurallar('Set<X> s = EnumSet.of(X.A);'), [], "EnumSet.of serbest")
for yontem in ["repeat(3)", "isBlank()", "strip()", "stripLeading()", "stripTrailing()", "lines()", "formatted(1)", "indent(2)"]:
    esit(kurallar("Object y = s." + yontem + ";"), ["java11-string"], "String." + yontem + " yakalanır")
esit(kurallar("List<Integer> l = s.stream().toList();"), ["java-akis"], "Stream.toList() yakalanır")
esit(kurallar("Object l = s.collect(Collectors.toUnmodifiableList());"), ["java-akis"], "Collectors.toUnmodifiableList yakalanır")
esit(kurallar("boolean b = Optional.ofNullable(x).isEmpty();"), ["java-akis"], "Optional.isEmpty yakalanır")
esit(kurallar("boolean b = list.isEmpty() || text.isEmpty();"), [], "List/String.isEmpty serbest")
esit(kurallar("byte[] b = in.readAllBytes();"), ["java-akis"], "InputStream.readAllBytes yakalanır")
esit(kurallar("import java.time.LocalDate;"), ["java-time"], "java.time yakalanır (desugaring kapalı)")
esit(kurallar("import java.time.LocalDate;", java_time=False), [], "desugaring açıkken java.time serbest")
esit(kurallar("var x = 5;"), ["var"], "var yakalanır")
esit(kurallar("for (var s : liste) { }"), ["var"], "for içindeki var yakalanır")
esit(kurallar("int variable = 5; String varsayilan = \"x\";"), [], "var ile başlayan adlar serbest")
esit(kurallar("char c = '\"'; String s = \"a\\\\\\\"(?U)\";"), ["regex-unicode"], "kaçışlı tırnaklar doğru ayrıştırılır")
esit(check.tara_metin("int a;\n// x\nPattern p = Pattern.compile(\"(?U)x\");\n")[0][0], 3, "bulgu doğru satırı gösterir")

# Geçici bir proje kökünde uçtan uca: bozuk dosya FAIL, izin listesi geçirir, artık satır FAIL, desugaring algısı.
with tempfile.TemporaryDirectory() as kok:
    java = os.path.join(kok, "app", "src", "main", "java", "com", "ornek")
    os.makedirs(java)
    os.makedirs(os.path.join(kok, "tests", "android_uyum"))
    with open(os.path.join(java, "Bozuk.java"), "w", encoding="utf-8") as f:
        f.write(BOZUK)
    with open(os.path.join(kok, "app", "build.gradle"), "w", encoding="utf-8") as f:
        f.write("android {\n  compileOptions {\n    // coreLibraryDesugaringEnabled true\n  }\n}\n")
    yeni, gecen, artik, sayi, jt = check.tara(kok)
    esit([(k, no) for _, no, k, _ in yeni], [("regex-unicode", 4)], "geçici kök: bozuk dosya bulunur")
    esit(jt, True, "yorumdaki desugaring satırı sayılmaz (java.time kuralı açık)")
    esit(sessiz_main(["check.py", kok]), 1, "bulgu varken çıkış 1")
    izin = os.path.join(kok, "tests", "android_uyum", "izin-listesi.txt")
    with open(izin, "w", encoding="utf-8") as f:
        f.write("# geçici\nregex-unicode|" + os.path.join("app", "src", "main", "java", "com", "ornek", "Bozuk.java")
                + "|" + 'private static final Pattern BOSLUK = Pattern.compile("(?U)\\\\s+");' + "\n")
    esit(sessiz_main(["check.py", kok]), 0, "izin listesindeki bulgu geçer")
    with open(izin, "a", encoding="utf-8") as f:
        f.write("java9-koleksiyon|app/src/main/java/Yok.java|List.of(1);\n")
    esit(sessiz_main(["check.py", kok]), 1, "artık bulunmayan izin satırı hata")
    with open(os.path.join(kok, "app", "build.gradle"), "w", encoding="utf-8") as f:
        f.write("android {\n  compileOptions {\n    coreLibraryDesugaringEnabled true\n  }\n}\n")
    esit(check.desugar_acik(kok), True, "desugaring açık algılanır")

print(("FAIL " if bad else "PASS ") + "%d/%d android_uyum tarayıcı testi" % (n - bad, n))
sys.exit(1 if bad else 0)
