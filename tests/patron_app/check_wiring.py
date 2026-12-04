"""Faz 2 Patron Kokpiti: bağlantı ve güvenlik kurallarının statik denetimi.

Derleme denetimi tests/yaghane_ui/run.sh'tadır (Android imza stub'larıyla); burada iş emrindeki kurallar
(log yok, Origin yok, tek yazma /okundu, FLAG_SECURE, yedekten çıkarma, exported=false, yerel kasa yok…)
kaynak metinden doğrulanır.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "app/src/main/java/com/zeytindefteri/app"
RES = ROOT / "app/src/main/res/xml"
checks = 0


def check(value, what):
    global checks
    checks += 1
    if not value:
        print("BAŞARISIZ: " + what)
        sys.exit(1)


def read(name):
    return (APP / name).read_text(encoding="utf-8")


YENI = [
    "SifreliMetin.java", "FabrikaAnahtari.java", "KokpitModel.java", "OlayModel.java", "PatronYanit.java",
    "SiraPatronIstemci.java", "PatronDepo.java", "PatronEkran.java", "PatronGirisActivity.java",
    "FabrikaParolaActivity.java", "PatronOlaylarActivity.java", "PatronDefterActivity.java",
    "PatronBilgiActivity.java", "PatronCariActivity.java", "PatronKasaActivity.java", "YaghaneHomeActivity.java",
]
SAF = ["SifreliMetin.java", "FabrikaAnahtari.java", "KokpitModel.java", "OlayModel.java", "PatronYanit.java"]

# ---------------------------------------------------------------- log yok, saf sınıflarda android yok
for name in YENI:
    text = read(name)
    check(not re.search(r"\bLog\.[a-z]\(|System\.(out|err)|printStackTrace", text), name + ": log / konsol çıktısı yok")
for name in SAF:
    check("import android." not in read(name), name + ": saf Java (android.* importu yok)")

# ---------------------------------------------------------------- istemci
ist = read("SiraPatronIstemci.java")
check("SiraBulut.TABAN" in ist, "istemci SiraBulut.TABAN kullanır")
taban = re.search(r'TABAN = "([^"]+)"', read("SiraBulut.java")).group(1)
stub = (ROOT / "tests/patron_app/stubs/app/SiraBulut.java").read_text(encoding="utf-8")
check(taban == "https://sira.zeytindefteri.tr" and ('"' + taban + '"') in stub, "TABAN stub'ı gerçek değerle aynı")
check(not re.search(r"header\(\s*\"Origin\"", ist) and "addHeader" not in ist, "Origin başlığı gönderilmez")
check('header("Cookie", PatronYanit.CEREZ_ADI + "=" + cerez)' in ist, "çerez Cookie başlığıyla gider")
uclar = sorted(set(re.findall(r'"(/api/yaghane/[a-z/]+)', ist)))
check(uclar == ["/api/yaghane/cikis", "/api/yaghane/giris", "/api/yaghane/kokpit", "/api/yaghane/olaylar",
                "/api/yaghane/olaylar/okundu"], "yalnız giris, cikis, kokpit, olaylar, okundu: " + str(uclar))
check(ist.count(".post(RequestBody") == 3, "POST yalnız giris, okundu ve cikis")
check(not re.search(r"\.(put|patch)\(RequestBody|\.delete\(", ist), "PUT/DELETE/PATCH yok")
check("Looper.myLooper() == Looper.getMainLooper()" in ist, "UI iş parçacığında ağ engellenir")
check("Executors.newSingleThreadExecutor()" in ist, "ağ arka plan iş parçacığında")
check("depo.cerezSil()" in ist and "Tur.OTURUM_YOK" in ist, "401'de çerez silinir")

# ---------------------------------------------------------------- depo
depo = read("PatronDepo.java")
check('"AndroidKeyStore"' in depo and '"AES/GCM/NoPadding"' in depo, "Keystore AES/GCM")
check("KeyProperties.BLOCK_MODE_GCM" in depo and "setKeySize(256)" in depo, "Keystore anahtarı GCM, 256 bit")
check('PREF = "patron_kokpit"' in depo and 'ONBELLEK = "patron_onbellek"' in depo, "tercih dosyası adları")
check("kullaniciEki(new SessionManager(context).getUserUid())" in depo, "takma ad kullanıcıya özel")
check("adCoz" not in depo and "gorunenAd" not in depo, "depo çözülmüş isim yazmaz")
check("putString(K_SIR" not in depo and "putString(K_CEREZ" not in depo, "sır ve çerez düz yazılmaz")
cikis = depo[depo.index("void cikis()"):depo.index("// ---", depo.index("void cikis()"))]
check("sirSil()" in cikis and "prefs().edit().clear()" in cikis and "onbellek().edit().clear()" in cikis
      and "deleteEntry" in cikis, "çıkış: çerez, sır, önbellek ve Keystore anahtarı silinir")
backup = (RES / "push_backup_rules.xml").read_text(encoding="utf-8")
extract = (RES / "push_data_extraction_rules.xml").read_text(encoding="utf-8")
for f in ["patron_kokpit.xml", "patron_onbellek.xml"]:
    check(('domain="sharedpref" path="' + f + '"') in backup, f + " Google yedeğine girmez")
    check(extract.count('domain="sharedpref" path="' + f + '"') == 2, f + " bulut yedeği ve cihaz aktarımına girmez")
onbellek_yazan = [n for n in YENI if "OnbellekYaz(" in read(n) and n != "PatronDepo.java"]
check(onbellek_yazan == ["SiraPatronIstemci.java"], "önbelleğe yalnız istemci ham cevabı yazar")

# ---------------------------------------------------------------- ekranlar
giris = read("PatronGirisActivity.java")
check("sira.zeytindefteri.tr'deki patron hesabınız" in giris, "giriş açıklaması")
check("TYPE_TEXT_VARIATION_PASSWORD" in giris and 'sifre.setText("")' in giris, "şifre gizli alan, sonra temizlenir")
check("putString" not in giris, "giriş ekranı şifre kaydetmez")

parola = read("FabrikaParolaActivity.java")
check("WindowManager.LayoutParams.FLAG_SECURE" in parola, "parola ekranı FLAG_SECURE")
check("Fabrika parolasının basılı bir yedeğini ofiste güvenli bir yerde saklayın. "
      in parola and "Kaybolursa müşteri isimleri ve ileride kasa kayıtları okunamaz." in parola, "zorunlu uyarı metni")
check('"Basılı yedeğim var"' in parola and "if (!yedek.isChecked())" in parola, "yedek kutusu işaretlenmeden kaydedilmez")
check("Parola hatalı (bir harf yanlış olabilir)." in parola, "parolaOku null mesajı")
check("Bu parola bu fabrikanın değil." in parola and "FabrikaAnahtari.izTutar(" in parola, "iz eşleşmezse mesajı")
check("depo.sirKaydet(sir)" in parola and "Arrays.fill(sir" in parola, "sır Keystore'a, bellekten silinir")
check("depo.parolaAtla(true)" in parola, "Şimdilik atla")

home = read("YaghaneHomeActivity.java")
for metin in ["ŞİMDİ İŞLENİYOR", "BUGÜN", "SIRADA", "TESLİM VE HAK", "Uyarılar", "İsimleri görmek için fabrika parolasını girin",
              "Çevrimdışı · son güncelleme", "Son güncelleme ", "↻ Yenile", "Beklenen sıkım ücreti"]:
    check(metin in home, "kokpitte: " + metin)
check("k.duraklamaMetni()" in home and "YaghaneUi.CORAL" in home, "duraklama kırmızı şerit")
check("PatronOlaylarActivity.ac(" in home, "uyarılara dokununca olay listesi")
check("PatronEkran.giriseDon(this)" in home and "PatronEkran.parolaEkrani(this)" in home, "oturum/anahtar yönlendirmesi")

olay = read("PatronOlaylarActivity.java")
check("istemci.okundu(son)" in olay and "istemci.olaylar(" in olay, "olay ekranı açılınca okundu")

bilgi = read("PatronBilgiActivity.java")
check("Kasa ve cari ofis bilgisayarından girilecek; bu ekran yakında burada görünecek." in bilgi, "Cari/Kasa bilgi kartı")
for name in ["PatronBilgiActivity.java", "PatronCariActivity.java", "PatronKasaActivity.java", "PatronDefterActivity.java",
             "YaghaneHomeActivity.java", "PatronOlaylarActivity.java", "PatronEkran.java"]:
    text = read(name)
    check("YaghaneFinance" not in text and "YaghaneQueue" not in text and "YaghaneWebBridge" not in text,
          name + ": yerel kasa/kuyruk ve web köprüsü yok")

ui = read("YaghaneUi.java")
nav = ui[ui.index("public static View bottomNav"):ui.index("private static View navItem")]
for hedef in ["YaghaneHomeActivity", "PatronDefterActivity", "PatronCariActivity", "PatronKasaActivity"]:
    check("go(a, " + hedef + ".class)" in nav, "alt menü → " + hedef)
for eski in ["YaghaneLedgerActivity", "YaghaneCariActivity", "YaghaneKasaActivity"]:
    check(eski not in nav, "alt menüde eski " + eski + " yok")
more = ui[ui.index("public static void more"):]
check("Fabrika parolasını yeniden gir" in more and "PatronEkran.cikis(a)" in more and "BuildConfig.VERSION_NAME" in more,
      "Daha Fazla: parola, çıkış, sürüm")
check("YaghaneUi.confirm(a, \"Çıkış yapılsın mı?\"" in read("PatronEkran.java"), "çıkış onaylı")

# İz önce sunucudan taze alınır; önbellek yalnız ağ hatasında (Anahtarı yenile sonrası eski iz doğru parolayı reddetmesin).
iz_govde = parola[parola.index("private void izGetir()"):parola.index("private void izOnbellektenAyarla(")]
check("istemci.kokpit(null)" in iz_govde and "kokpitOnbellek" not in iz_govde, "parola ekranı izi sunucudan taze alır")
check("izOnbellektenAyarla(h.getMessage())" in iz_govde, "önbellekteki iz yalnız sunucuya ulaşılamazsa")

# ---------------------------------------------------------------- korunan sınıflar ve manifest
for name in ["TezgahWebMill.java", "YaghaneWebBridge.java", "YaghaneQueue.java", "YaghaneFinance.java"]:
    check((APP / name).exists(), name + " silinmedi (Faz 6)")
manifest = (ROOT / "app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
for act in ["PatronGirisActivity", "FabrikaParolaActivity", "PatronOlaylarActivity", "PatronDefterActivity",
            "PatronCariActivity", "PatronKasaActivity"]:
    check('<activity android:name=".' + act + '" android:exported="false" />' in manifest, act + " manifestte, exported=false")
check("PatronBilgiActivity" not in manifest, "soyut taban sınıf manifestte yok")
gradle = (ROOT / "app/build.gradle").read_text(encoding="utf-8")
check("versionCode 14" in gradle and "versionName '1.6.1'" in gradle, "versionCode/versionName değişmedi")

print("PASS: %d patron kokpiti bağlantı/güvenlik denetimi" % checks)
