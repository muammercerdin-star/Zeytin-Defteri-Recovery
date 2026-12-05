#!/usr/bin/env python3
"""Android uyumluluk taraması (T4a).

app/src/main/java altındaki .java dosyalarında minSdk 24 Android'de bulunmayan ya da davranışı farklı olan
kullanımları arar; bulursa çıkış kodu 1 ile hata verir. Android koduna dokunmaz, yalnız okur.

Kurallar:
  regex-unicode   regex'te "(?U)" satır içi bayrağı ya da Pattern.UNICODE_CHARACTER_CLASS (Android ICU regex
                  desteklemez; PatternSyntaxException ile çöker).
  java9-koleksiyon List.of / Set.of / Map.of / Map.ofEntries / Map.entry / *.copyOf (API 30+/33+).
  java11-string   String.repeat / isBlank / strip / stripLeading / stripTrailing / lines / formatted / indent.
  java-akis       Stream.toList(), Collectors.toUnmodifiableList/Set/Map, Optional.isEmpty,
                  InputStream.readAllBytes / readNBytes / transferTo.
  java-time       java.time (core library desugaring kapalıyken API 26+). app/build.gradle'da
                  coreLibraryDesugaringEnabled true ise bu kural kapanır.
  var             "var" anahtar sözcüğü (kaynak sürümü 8).

Yanlış alarma karşı: yorumlar ve dize içerikleri API kurallarında görülmez. "(?U)" kuralı dizelere bakar, ama
düz açıklama cümlesi gibi görünen dizeleri (ters bölü yok, en az iki sözcük) atlar. Bilinçli istisna için satırın
sonuna "// android-uyum: izinli (sebep)" yazılır. Bugünkü kodda kalan bilinen bulgular izin-listesi.txt'te
("kural|dosya|satırın kırpılmış metni"); orada olup artık bulunmayan satırlar da hata sayılır (liste temiz tutulur).

Kullanım:  python3 tests/android_uyum/check.py [kök] [--dosya yol ...]
"""
import os
import re
import sys

IZIN_ISARETI = re.compile(r"//\s*android-uyum:\s*izinli\s*\(([^)]+)\)")

API_KURALLARI = [
    ("regex-unicode", re.compile(r"\bUNICODE_CHARACTER_CLASS\b")),
    ("java9-koleksiyon", re.compile(r"\b(?:List|Set|Map)\s*\.\s*(?:of|copyOf)\s*\(")),
    ("java9-koleksiyon", re.compile(r"\bMap\s*\.\s*(?:ofEntries|entry)\s*\(")),
    ("java11-string", re.compile(r"\.\s*(?:repeat|isBlank|strip|stripLeading|stripTrailing|formatted|indent)\s*\(")),
    ("java11-string", re.compile(r"\.\s*lines\s*\(\s*\)")),
    ("java-akis", re.compile(r"\.\s*toList\s*\(\s*\)")),
    ("java-akis", re.compile(r"\bCollectors\s*\.\s*toUnmodifiable(?:List|Set|Map)\s*\(")),
    # Optional.isEmpty: tür bilinmediği için yalnız Optional zinciri ya da adı Optional/opt olan değişken.
    ("java-akis", re.compile(r"\bOptional\s*\.\s*(?:of|ofNullable|empty)\s*\([^;]*?\)\s*\.\s*isEmpty\s*\(\s*\)")),
    ("java-akis", re.compile(r"\b(?:opt|optional|[a-z][A-Za-z0-9_]*Opt(?:ional)?)\s*\.\s*isEmpty\s*\(\s*\)")),
    ("java-akis", re.compile(r"\.\s*(?:readAllBytes|readNBytes|transferTo)\s*\(")),
    ("java-time", re.compile(r"\bjava\s*\.\s*time\b")),
    ("var", re.compile(r"(?:^|[;{(,]\s*|\bfor\s*\(\s*|\bfinal\s+)var\s+[A-Za-z_][A-Za-z0-9_]*\s*(?:=|:)")),
]

# "(?U)" ya da "(?iU)" gibi U içeren satır içi bayrak grubu.
UNICODE_BAYRAK = re.compile(r"\(\?[a-zA-Z]*U[a-zA-Z]*(?:-[a-zA-Z]*)?[):]")


def desugar_acik(kok):
    """app/build.gradle'da core library desugaring açık mı (yorumlar hariç)."""
    yol = os.path.join(kok, "app", "build.gradle")
    try:
        with open(yol, encoding="utf-8") as f:
            metin = f.read()
    except OSError:
        return False
    metin = re.sub(r"/\*.*?\*/", "", metin, flags=re.S)
    metin = re.sub(r"//[^\n]*", "", metin)
    return re.search(r"coreLibraryDesugaringEnabled\s*(?:=\s*)?true", metin) is not None


def ayristir(kaynak):
    """Kaynağı ikiye ayırır: (yalnız kod: yorum ve dize içleri boşlukla) ve dize literalleri [(satır, içerik)].

    Satır numaraları korunur. Karakter literalleri de boşaltılır.
    """
    kod = []
    dizeler = []
    i = 0
    n = len(kaynak)
    satir = 1
    while i < n:
        c = kaynak[i]
        if kaynak.startswith("//", i):
            j = kaynak.find("\n", i)
            j = n if j < 0 else j
            kod.append(" " * (j - i))
            i = j
            continue
        if kaynak.startswith("/*", i):
            j = kaynak.find("*/", i + 2)
            j = n if j < 0 else j + 2
            parca = kaynak[i:j]
            kod.append(re.sub(r"[^\n]", " ", parca))
            satir += parca.count("\n")
            i = j
            continue
        if kaynak.startswith('"""', i):
            j = kaynak.find('"""', i + 3)
            j = n if j < 0 else j + 3
            parca = kaynak[i:j]
            dizeler.append((satir, parca[3:-3]))
            kod.append('"' + re.sub(r"[^\n]", " ", parca[1:-1]) + '"')
            satir += parca.count("\n")
            i = j
            continue
        if c == '"' or c == "'":
            j = i + 1
            while j < n and kaynak[j] != c and kaynak[j] != "\n":
                if kaynak[j] == "\\":
                    j += 1
                j += 1
            j = min(j + 1, n)
            if c == '"':
                dizeler.append((satir, kaynak[i + 1:j - 1]))
            kod.append(c + " " * max(0, j - i - 2) + (c if j - i >= 2 else ""))
            i = j
            continue
        if c == "\n":
            satir += 1
        kod.append(c)
        i += 1
    return "".join(kod), dizeler


def aciklama_mi(icerik):
    """Düz açıklama cümlesi gibi mi: ters bölü yok ve en az iki harfli sözcük var."""
    if "\\" in icerik:
        return False
    sozcukler = [s for s in re.split(r"\s+", icerik) if re.fullmatch(r"[A-Za-zÇĞİÖŞÜçğıöşü]{2,}[.,:;!?]?", s)]
    return len(sozcukler) >= 2


def tara_metin(kaynak, java_time_kurali=True):
    """Bir dosyanın bulguları: [(satır no, kural)]."""
    kod, dizeler = ayristir(kaynak)
    kaynak_satirlari = kaynak.split("\n")
    bulgular = []

    def izinli(no):
        return 0 < no <= len(kaynak_satirlari) and IZIN_ISARETI.search(kaynak_satirlari[no - 1]) is not None

    for no, satir in enumerate(kod.split("\n"), start=1):
        for ad, desen in API_KURALLARI:
            if ad == "java-time" and not java_time_kurali:
                continue
            if desen.search(satir) and not izinli(no):
                bulgular.append((no, ad))
    for no, icerik in dizeler:
        if UNICODE_BAYRAK.search(icerik) and not aciklama_mi(icerik) and not izinli(no):
            bulgular.append((no, "regex-unicode"))
    gorulen = set()
    tekil = []
    for b in sorted(bulgular):
        if b not in gorulen:
            gorulen.add(b)
            tekil.append(b)
    return tekil


def izin_listesi(kok):
    yol = os.path.join(kok, "tests", "android_uyum", "izin-listesi.txt")
    liste = set()
    try:
        with open(yol, encoding="utf-8") as f:
            for satir in f:
                satir = satir.strip()
                if satir and not satir.startswith("#"):
                    liste.add(satir)
    except OSError:
        pass
    return liste


def java_dosyalari(kok):
    taban = os.path.join(kok, "app", "src", "main", "java")
    for dizin, _, dosyalar in os.walk(taban):
        for ad in sorted(dosyalar):
            if ad.endswith(".java"):
                yield os.path.join(dizin, ad)


def tara(kok, dosyalar=None):
    """Dönen: (yeni bulgular, izin listesiyle geçenler, artık bulunmayan izin satırları, dosya sayısı)."""
    java_time = not desugar_acik(kok)
    izin = izin_listesi(kok)
    kullanilan = set()
    yeni = []
    gecen = []
    sayi = 0
    for yol in (dosyalar if dosyalar is not None else java_dosyalari(kok)):
        sayi += 1
        with open(yol, encoding="utf-8") as f:
            kaynak = f.read()
        satirlar = kaynak.split("\n")
        goreli = os.path.relpath(yol, kok)
        for no, kural in tara_metin(kaynak, java_time):
            anahtar = kural + "|" + goreli + "|" + satirlar[no - 1].strip()
            if anahtar in izin:
                kullanilan.add(anahtar)
                gecen.append((goreli, no, kural))
            else:
                yeni.append((goreli, no, kural, satirlar[no - 1].strip()))
    artik = sorted(izin - kullanilan) if dosyalar is None else []
    return yeni, gecen, artik, sayi, java_time


def main(argv):
    kok = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    dosyalar = None
    args = list(argv[1:])
    if args and not args[0].startswith("--"):
        kok = os.path.abspath(args.pop(0))
    if args and args[0] == "--dosya":
        dosyalar = [os.path.abspath(x) for x in args[1:]]
    yeni, gecen, artik, sayi, java_time = tara(kok, dosyalar)
    for goreli, no, kural, metin in yeni:
        print("HATA %s:%d [%s] %s" % (goreli, no, kural, metin[:160]))
    for goreli, no, kural in gecen:
        print("İZİNLİ (geçici) %s:%d [%s]" % (goreli, no, kural))
    for a in artik:
        print("HATA izin-listesi.txt'te artık bulunmayan satır (listeden silin): " + a)
    durum = "FAIL" if (yeni or artik) else "PASS"
    print("%s android_uyum: %d dosya, %d yeni bulgu, %d geçici izinli, java.time kuralı %s" % (
        durum, sayi, len(yeni), len(gecen), "açık" if java_time else "kapalı (desugaring açık)"))
    return 1 if (yeni or artik) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
