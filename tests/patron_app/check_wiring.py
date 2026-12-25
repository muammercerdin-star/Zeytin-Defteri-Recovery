"""Faz 2 Patron Kokpiti + Faz 3 patron bildirimi: bağlantı ve güvenlik kurallarının statik denetimi.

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
    "PatronBildirim.java", "PatronBildirimKayit.java", "PatronBildirimAyarActivity.java",
    # T3b
    "CariModel.java", "CariOnbellek.java", "PatronUreticiActivity.java",
    # T4b
    "KasaModel.java", "KasaOnbellek.java", "OlayKasaMetin.java", "PatronKasaDestek.java", "PatronKasaEkran.java",
    # T8
    "KantarModel.java",
    # T13
    "BakimModel.java", "PatronMakineActivity.java",
    # T5
    "DepoModel.java", "OlayStokMetin.java", "PatronStokDestek.java", "PatronDepoActivity.java",
    # T9
    "RaporModel.java", "PatronRaporActivity.java",
    # YD45
    "PatronBicim.java",
]
SAF = ["SifreliMetin.java", "FabrikaAnahtari.java", "KokpitModel.java", "OlayModel.java", "PatronYanit.java",
       "CariModel.java", "CariOnbellek.java", "KasaModel.java", "KasaOnbellek.java", "OlayKasaMetin.java",
       "KantarModel.java", "BakimModel.java"]
SAF.extend(["DepoModel.java", "OlayStokMetin.java", "RaporModel.java", "PatronBicim.java"])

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
uclar = sorted(set(re.findall(r'"(/api/yaghane/[a-z/-]+)', ist)))
check(uclar == ["/api/yaghane/ambalaj", "/api/yaghane/bakim", "/api/yaghane/cari", "/api/yaghane/cikis",
                "/api/yaghane/depo", "/api/yaghane/giris", "/api/yaghane/gun-kapanis", "/api/yaghane/kasa",
                "/api/yaghane/kasa-acilis", "/api/yaghane/kokpit", "/api/yaghane/olaylar", "/api/yaghane/olaylar/okundu",
                "/api/yaghane/patron/ayar", "/api/yaghane/patron/cihaz", "/api/yaghane/pirina",
                "/api/yaghane/rapor", "/api/yaghane/uretici"],
      "yalnız beklenen GET + mevcut yazma uçları: " + str(uclar))
check(ist.count(".post(RequestBody") == 5, "POST yalnız giris, okundu, cikis, patron/cihaz ve patron/ayar")
check(not re.search(r"\.(put|patch)\(RequestBody", ist), "PUT/PATCH yok")
check(ist.count(".delete(RequestBody") == 1, "DELETE yalnız bir yerde")
sil_govde = ist[ist.index("void cihazSil("):ist.index("Integer hatEsigiYaz(")]
check(".delete(RequestBody" in sil_govde and '"/api/yaghane/patron/cihaz"' in sil_govde, "DELETE yalnız /patron/cihaz (cihazSil)")
yeni = ist[ist.index("String yeniOlaylar("):ist.index("void cihazKaydet(")]
check("calis(KISA, istek)" in yeni and "OnbellekYaz" not in yeni, "itme için olaylar kısa zaman aşımıyla, önbelleğe yazmadan")
check(".callTimeout(8, TimeUnit.SECONDS)" in ist, "kısa istemci 8 sn")
check("Looper.myLooper() == Looper.getMainLooper()" in ist, "UI iş parçacığında ağ engellenir")
check("Executors.newSingleThreadExecutor()" in ist, "ağ arka plan iş parçacığında")
check("depo.cerezSil()" in ist and "Tur.OTURUM_YOK" in ist, "401'de çerez silinir")

# T3b: patron telefonu cari için YAZMAZ — /uretici ve /cari yalnız getir() (GET) ile; POST sayısı değişmedi (5).
cari_govde = ist[ist.index("String ureticiler()"):ist.index("int okundu(")]
check('getir("/api/yaghane/uretici")' in cari_govde and 'getir("/api/yaghane/cari?sonra="' in cari_govde, "cari: /uretici ve /cari yalnız getir (GET)")
check(not re.search(r"\.(post|put|patch|delete)\(", cari_govde) and "RequestBody" not in cari_govde, "cari bölümünde yazma çağrısı yok")
check(ist.count('"/api/yaghane/uretici') == 1 and ist.count('"/api/yaghane/cari') == 1, "cari uçları istemcide tek yerde")
check("CariOnbellek.SAYFA_LIMIT" in cari_govde and "CariOnbellek.devam(sayfa)" in cari_govde, "cari sayfa sayfa (500), devam=false olana kadar")
check("CariOnbellek.tamGerekli(" in cari_govde and "CariOnbellek.sonKimlik(eski.cari)" in cari_govde, "artımlı ?sonra=son_id + günde bir tam yenileme")
check("depo.cariOnbellekYaz(uretici, birlesik," in cari_govde, "önbelleğe yalnız ham üretici + birleşik ham cari yazılır")
for name in YENI + ["PatronCariActivity.java", "PatronDefterActivity.java"]:
    text = read(name)
    if name == "SiraPatronIstemci.java":
        continue
    check('"/api/yaghane/cari' not in text and '"/api/yaghane/uretici' not in text and '"/api/yaghane/bakim' not in text, name + ": cari/bakim ucuna doğrudan istek yok")
    check('"/api/yaghane/kasa' not in text and '"/api/yaghane/gun-kapanis' not in text, name + ": kasa ucuna doğrudan istek yok")

# T4b/YD42: patron telefonu kasa için YAZMAZ — /kasa, /gun-kapanis ve /kasa-acilis yalnız getir() (GET) ile; POST sayısı hala 5.
kasa_govde = ist[ist.index("String kasaSayfasi("):]
check('getir("/api/yaghane/kasa?gun="' in kasa_govde and 'getir("/api/yaghane/gun-kapanis?gun="' in kasa_govde
      and 'getir("/api/yaghane/gun-kapanis?son=1&once="' in kasa_govde
      and 'getir("/api/yaghane/kasa-acilis?gun="' in kasa_govde, "kasa: yalnız GET uçları (kasa-acilis dahil)")
check("KasaOnbellek.acilisGocEksik(" in kasa_govde, "kasa-acilis yalnız 503 GOC_GEREKLI'de eski yola düşer")
check(not re.search(r"\.(post|put|patch|delete)\(", kasa_govde) and "RequestBody" not in kasa_govde, "kasa bölümünde yazma çağrısı yok")
check(ist.count('"/api/yaghane/kasa') == 3 and ist.count('"/api/yaghane/gun-kapanis') == 2, "kasa uçları yalnız gün, aralık ve açılış GET metotlarında")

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

# ---------------------------------------------------------------- T3b: çözülmüş cari diske / log'a gitmez
cari_ob = read("CariOnbellek.java")
check("kayitCoz" not in cari_ob and "FabrikaAnahtari" not in cari_ob, "önbellek kuralları çözmez (ham JSON kalır)")
check("cariOnbellekYaz(String ureticiJson, String cariJson" in depo and "kayitCoz" not in depo and "CariModel" not in depo,
      "depo cari için yalnız ham JSON alır; model/çözme yok")
for name in ["CariModel.java", "CariOnbellek.java", "PatronCariActivity.java", "PatronUreticiActivity.java",
             "PatronDefterActivity.java", "YaghaneHomeActivity.java", "PatronEkran.java",
             "KasaModel.java", "KasaOnbellek.java", "OlayKasaMetin.java", "PatronKasaDestek.java", "PatronKasaEkran.java",
             "PatronKasaActivity.java"]:
    text = read(name)
    check(not re.search(r"SharedPreferences|getSharedPreferences|putString|openFileOutput|FileOutputStream|FileWriter|"
                        r"SQLiteDatabase|DatabaseHelper|Files\.write", text), name + ": çözülmüş cari/kasa diske yazılmaz")
    check(not re.search(r"\bLog\.[a-z]\(|System\.(out|err)|printStackTrace", text), name + ": log yok")
check("kasaOnbellekYaz(String gun, String kasaJson" in depo and "KasaModel" not in depo, "depo kasa için yalnız ham JSON alır; model/çözme yok")
check("kayitCoz" not in read("KasaOnbellek.java") and "FabrikaAnahtari" not in read("KasaOnbellek.java"), "kasa önbellek kuralları çözmez")
check("Arrays.fill(anahtar, (byte) 0)" in read("PatronKasaDestek.java") and "PatronEkran.veriAnahtari(depo, k)" in read("PatronKasaDestek.java"),
      "kasa veri anahtarı veriAnahtari() ile türetilir ve iş bitince sıfırlanır")
check("Arrays.fill(anahtar, (byte) 0)" in read("PatronEkran.java") and "FabrikaAnahtari.veriAnahtari(sir, k.kisaAd)" in read("PatronEkran.java"),
      "veri anahtarı iz eşleşmesinden sonra türetilir ve iş bitince sıfırlanır")
check("FabrikaAnahtari.izTutar(sir, k.kisaAd, k.anahtarIzi)" in read("PatronEkran.java"), "veri anahtarı yalnız iz tutarsa")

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
check("sonOlayId - PENCERE" not in olay and "OlayModel.sonOlaylariCek(" in ist, "olaylar pencere aşımında son sayfaya ilerler")

bilgi = read("PatronBilgiActivity.java")
check("Kasa ve cari takibi bu fabrikada henüz açılmamış." in bilgi, "Cari/Kasa bilgi kartı")
check("extends PatronBilgiActivity" in read("PatronKasaActivity.java") and "new PatronKasaEkran(this)" in read("PatronKasaActivity.java"),
      "PatronKasaActivity 0 satır silmeyle PatronBilgiActivity'den türeyip PatronKasaEkran'a bağlanır")

# ---------------------------------------------------------------- T4b ekran ve güvenlik denetimleri
pkd = read("PatronKasaDestek.java")
pke = read("PatronKasaEkran.java")
check("PatronBilgiActivity.YAKINDA" in pkd and "PatronKasaDestek.kasaKapaliKarti(a)" in pke,
      "Kasa: kasa_acik=0 iken bilgi kartı gösterilir")
check('"Kasa için fabrika parolasını girin"' in pkd and "PatronEkran.parolaEkrani(a)" in pkd and "PatronKasaDestek.kasaParolaKarti(a)" in pke,
      "Kasa: parola yokken fabrika parolası kartı ve parola ekranı bağlantısı")
kasa_arka = pkd[pkd.index("static PatronYanit.Hata kasaArkaPlanda("):pkd.index("static LinearLayout kokpitKasaKarti(")]
check("CariHal.KASA_KAPALI" in kasa_arka and kasa_arka.index("CariHal.KASA_KAPALI") < kasa_arka.index("istemci.kasaYenile(")
      and "depo.kasaOnbellekSil()" in kasa_arka, "kasa kapalıyken kasa ucuna istek yok, önbellek silinir")
check(kasa_arka.index("hal != PatronEkran.CariHal.HAZIR") < kasa_arka.index("istemci.kasaYenile("),
      "parola yokken kasa ucuna istek yok")
kasa_yeniler = [n for n in YENI if "istemci.kasaYenile(" in read(n)]
check(kasa_yeniler == ["PatronKasaDestek.java"], "kasa yenileme yalnız PatronKasaDestek.kasaArkaPlanda'dan: " + str(kasa_yeniler))
for metin in ["\"Bugün\"", "\"Dün\"", "BUGÜN NET", "GÜN SONU KAPANIŞI", "ÖDEME ŞEKLİNE GÖRE", "MASRAF KATEGORİLERİ", "KASA HAREKETLERİ"]:
    check(metin in pke, "Kasa ekranında: " + metin)
check("YaghaneUi.ORANGE" in pkd and "YaghaneUi.ORANGE_DIM" in pkd and "kp.farkKurus == 0L" in pkd,
      "fark != 0 iken turuncu rozet")
check('"KASA BUGÜN NET"' in pkd and "PatronKasaDestek.kokpitKasaKarti" in home and "kasaGerekirseYenile()" in home,
      "Kokpit: Kasa bugün net kartı ve 2 dk yenileme")
home_kasa = home[home.index("private void kasaGerekirseYenile()"):home.index("/** Kokpit \"bildirim.cihaz_kayitli")]
check("!k.kasaAcik" in home_kasa and "depo.kasaOnbellekSil()" in home_kasa and home_kasa.index("!k.kasaAcik") < home_kasa.index("SiraPatronIstemci.calistir("),
      "Kokpit: kasa kapalıyken kasa ucuna istek atılmaz")

# ---------------------------------------------------------------- T3b ekranları
pe = read("PatronEkran.java")
cari = read("PatronCariActivity.java")
ure = read("PatronUreticiActivity.java")
defter = read("PatronDefterActivity.java")
check("bilgiKarti(a, \"Cari\", PatronBilgiActivity.YAKINDA)" in pe and "PatronEkran.cariKapaliKarti(this)" in cari,
      "Cari: kasa kapalıyken bugünkü bilgi kartı aynen")
check('"Kasa ve cari için fabrika parolası gerekli"' in pe and "parolaEkrani(a)" in pe[pe.index("static LinearLayout cariParolaKarti"):]
      and "PatronEkran.cariParolaKarti(this)" in cari, "Cari: parola yoksa uyarı + parola ekranına bağlantı")
for metin in ["TOPLAM VERESİYE ALACAK", "Üretici ara", "İsimler ve tutarlar bu telefonda fabrika parolasıyla çözülür; sunucu göremez.",
              "CariModel.ara(satirlar", "PatronUreticiActivity.ac(this, id)", "model.liste("]:
    check(metin in cari, "Cari ekranında: " + metin)
check("CariModel.bakiyeYaz(" in cari and '" B"' not in cari and '" A"' not in cari,
      "Cari ekranı: bakiye tek kaynaktan CariModel.bakiyeYaz ile yazılır (' B'/' A' yok)")
check("Kayıtlar salt okunur; tahsilat ve düzeltme ofisten yapılır." in ure, "Üretici: salt okunur alt satırı")
for metin in ["BAKİYE", "Bu sezon", "Toplam yağ", "EKSTRE · ", "Typeface.ITALIC", "CariModel.ekstre(hs)", "\"Not\""]:
    check(metin in ure, "Üretici ekranında: " + metin)
check("cariArkaPlanda" not in ure and "istemci" not in ure, "Üretici ekranı ağa gitmez (önbellekten)")
check("Çevrimdışı · son güncelleme" in pe, "Cari: çevrimdışı uyarısı")
arka = pe[pe.index("static PatronYanit.Hata cariArkaPlanda("):pe.index("static TextView rozet(")]
check("CariHal.KASA_KAPALI" in arka and arka.index("CariHal.KASA_KAPALI") < arka.index("istemci.cariYenile()") and "depo.cariOnbellekSil()" in arka,
      "kasa kapalıyken cari ucuna istek yok, önbellek silinir")
check(arka.index("hal != CariHal.HAZIR") < arka.index("istemci.cariYenile()"), "parola yokken cari ucuna istek yok")
yeniler = [n for n in YENI + ["PatronCariActivity.java"] if "istemci.cariYenile()" in read(n)]
check(yeniler == ["PatronEkran.java"], "cari yenileme yalnız PatronEkran.cariArkaPlanda'dan: " + str(yeniler))
home_cari = home[home.index("private void cariGerekirseYenile()"):home.index("/** Kokpit \"bildirim.cihaz_kayitli")]
check("!k.kasaAcik" in home_cari and home_cari.index("!k.kasaAcik") < home_cari.index("SiraPatronIstemci.calistir("),
      "kokpit: kasa kapalıyken karta istek atılmaz")
check("CARI_YENILEME_MS" in home_cari, "kokpit: cari en çok 2 dakikada bir")
home_ciz = home[home.index("private void ciz()"):home.index("private LinearLayout veresiyeKarti(")]
check("PatronEkran.cariHali(depo, k) == PatronEkran.CariHal.HAZIR" in home_ciz and "veresiyeKarti(k)" in home_ciz,
      "kokpit: Veresiye kartı yalnız kasa açık ve parola doğruyken")
vk = home[home.index("private LinearLayout veresiyeKarti("):]
check('"VERESİYE ALACAK"' in vk and "go(this, PatronCariActivity.class)" in vk and "KokpitModel.YOK" in vk,
      "Veresiye kartı: dokununca Cari, veri yoksa —")
check("bugunVeresiye(gun)" in home and "bugunTahsilat(gun)" in home and "borcluSayisi()" in home, "Veresiye kartı: borçlu sayısı, bugünkü veresiye ve tahsilat")
check("PatronEkran.cariModeli(depo, k)" in defter and "cari.rozet(s.id)" in defter and '"Teslim edilmedi"' in defter
      and "cari.parasizTeslimMi(s.id, s.teslim)" in defter and "ROZET_PARASIZ" in defter,
      "Defter: rozet CariModel'den (sira_id), teslim edilmediyse 'Teslim edilmedi', parasız teslimde 'Parası yazılmadı'")
check("if (cari != null" in defter, "Defter: kasa kapalı / parola yoksa rozet yok")
check("cariModeli(PatronDepo depo, KokpitModel k)" in pe and "!k.kasaAcik" in pe[pe.index("static CariModel cariModeli("):], "cariModeli kasa kapalıyken null")
for name in ["PatronBilgiActivity.java", "PatronCariActivity.java", "PatronKasaActivity.java", "PatronDefterActivity.java",
             "YaghaneHomeActivity.java", "PatronOlaylarActivity.java", "PatronEkran.java", "PatronUreticiActivity.java",
             "CariModel.java", "CariOnbellek.java", "KasaModel.java", "KasaOnbellek.java", "OlayKasaMetin.java",
             "PatronKasaDestek.java", "PatronKasaEkran.java"]:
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

# Uyarılarda müşteri adı: sunucu sıranın ŞİFRELİ adını gönderir, telefon çözer; çözülmüş ad diske yazılmaz.
api_ol = (ROOT / "cloud/zeytin-sira/src/api.mjs").read_text(encoding="utf-8")
check("s.ad_sifreli, ol.eski" in api_ol and "ad_sifreli: x.ad_sifreli || null" in api_ol, "olaylar: şifreli ad sıra satırından")
check("PatronEkran.olayAdlariniCoz(depo, m)" in read("PatronOlaylarActivity.java"), "Uyarılar ekranı adları telefonda çözer")
check("PatronEkran.olayAdlariniCoz(depo, m).enYeni()" in read("PatronBildirim.java"), "bildirim metni adı telefonda çözer")
check("olayOnbellekYaz" not in read("OlayModel.java") and "adlariCoz" in read("OlayModel.java"), "çözme saf modelde; önbelleğe ham JSON")

# T3b ek: Cari ve Defter açılırken baştan çekim (30 dk içinde geri alınan teslim hemen yansısın); kokpit kartı artımlı.
check("cariArkaPlanda(depo, istemci, true, true)" in read("PatronCariActivity.java"), "Cari ekranı cariyi baştan çeker")
check("cariArkaPlanda(depo, istemci, true, true)" in read("PatronDefterActivity.java"), "Defter ekranı cariyi baştan çeker")
kantar_m = read("KantarModel.java")
check("plaka" not in kantar_m.lower() and "SharedPreferences" not in kantar_m and "FileOutputStream" not in kantar_m,
      "KantarModel salt okunur; plaka veya disk erişimi yok")
check("KantarModel.defterSatiri(s.kantar)" in read("PatronDefterActivity.java"), "Defter ekranı brüt/dara satırını KantarModel ile çizer")
check("cariArkaPlanda(depo, istemci, false)" in read("YaghaneHomeActivity.java"), "kokpit kartı artımlı kalır")
check("boolean tam = zorlaTam ||" in read("SiraPatronIstemci.java"), "zorlaTam tam yenilemeyi açar")

# Android'in düzenli ifade motoru (ICU) "(?U)" / UNICODE_CHARACTER_CLASS desteklemez; sınıf yüklenirken uygulamayı
# kapatır (T3b'de kokpit çöktü). Uygulama kodunda hiçbir yerde olmamalı.
import glob as _glob
_unicode_bayrak = [f for f in _glob.glob(str(ROOT / "app/src/main/java/**/*.java"), recursive=True)
                   if "(?U)" in open(f, encoding="utf-8").read() or "UNICODE_CHARACTER_CLASS" in open(f, encoding="utf-8").read()]
check(not _unicode_bayrak, "Android'de desteklenmeyen (?U) regex bayrağı yok: " + ", ".join(_unicode_bayrak))
check("RuntimeException | LinkageError" in read("PatronEkran.java"), "cari modeli hatası ekranı kapatmaz")
check("guvenliAltYazi(m, k.gun)" in read("YaghaneHomeActivity.java"), "veresiye alt yazısı korumalı")

# ---------------------------------------------------------------- korunan sınıflar ve manifest
for name in ["TezgahWebMill.java", "YaghaneWebBridge.java", "YaghaneQueue.java", "YaghaneFinance.java"]:
    check((APP / name).exists(), name + " silinmedi (Faz 6)")
manifest = (ROOT / "app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
for act in ["PatronGirisActivity", "FabrikaParolaActivity", "PatronOlaylarActivity", "PatronDefterActivity",
            "PatronCariActivity", "PatronKasaActivity", "PatronUreticiActivity", "PatronMakineActivity"]:
    check('<activity android:name=".' + act + '" android:exported="false" />' in manifest, act + " manifestte, exported=false")
check("PatronBilgiActivity" not in manifest, "soyut taban sınıf manifestte yok")
check(manifest.count("PatronUreticiActivity") == 1 and "<intent-filter" not in manifest[manifest.index(".PatronUreticiActivity"):manifest.index(".PatronUreticiActivity") + 120],
      "PatronUreticiActivity tek kayıt, intent-filter yok")
gradle = (ROOT / "app/build.gradle").read_text(encoding="utf-8")
check("versionCode 16" in gradle and "versionName '1.7.1'" in gradle, "versionCode/versionName 1.7.1 (YD45)")

# ================================================================ Faz 3: patron bildirimi
SUNUCU = ROOT / "cloud/zeytin-sira/src"
pb = (SUNUCU / "patron_bildirim.mjs").read_text(encoding="utf-8")
api = (SUNUCU / "api.mjs").read_text(encoding="utf-8")
# FCM iletisinde içerik yok: tek veri alanı type, notification bloğu yok (veriYalniz:true).
check("return { data: { type: PATRON_ITME_TURU }, veriYalniz: true };" in pb, "sunucu: patron iletisi yalnız type + veriYalniz:true")
check('PATRON_ITME_TURU = "patron_olay"' in pb, "sunucu: type = patron_olay")
fcm_cagrilari = re.findall(r"fcmGonder\(([^;]*);", pb)
check(fcm_cagrilari == ["env, c.fcm, patronIletisi(), simdi)"], "sunucu: patron FCM gönderimi yalnız patronIletisi() ile: " + str(fcm_cagrilari))
check(not re.search(r"baslik|metin|notification:", pb), "sunucu: patron_bildirim.mjs başlık/metin/notification kurmaz")
check("console." not in pb, "sunucu: patron_bildirim.mjs log yazmaz")
check(api.count("patronItele(") == 1, "api.mjs'de patronItele tek yerde (patronIteleGuvenli)")
check(re.search(r"fcmGonder\(env, a\.fcm", api) is not None and api.count("fcmGonder(") == 1, "api.mjs'deki tek fcmGonder çiftçi akışı (değişmedi)")

bil = read("PatronBildirim.java")
check('TUR = "patron_olay"' in bil, "telefon: type patron_olay")
check('KANAL_ADI = "Yağhane uyarıları"' in bil and "NotificationManager.IMPORTANCE_HIGH" in bil, "kanal Yağhane uyarıları, IMPORTANCE_HIGH")
check("b.setVisibility(Notification.VISIBILITY_PRIVATE);" in bil, "bildirim görünürlüğü PRIVATE")
check("b.setPublicVersion(genel.build());" in bil and "genel.setContentTitle(OlayModel.KILIT_METNI);" in bil,
      "kilit ekranı publicVersion: Yağhane: yeni uyarı")
genel = bil[bil.index("Notification.Builder genel"):bil.index("Notification.Builder b =")]
check("setContentText" not in genel and "setStyle" not in genel, "publicVersion içeriksiz")
check('OlayModel.KILIT_METNI' in bil and '"Yağhane: yeni uyarı"' in read("OlayModel.java"), "kilit metni OlayModel'de")
check("nm.notify(ETIKET, KIMLIK," in bil and 'ETIKET = "zd-patron-uyari"' in bil, "tek bildirim, sabit etiket")
check("new Intent(app, PatronOlaylarActivity.class)" in bil, "dokununca PatronOlaylarActivity")
check("depo.sonBildirilen()" in bil and "depo.sonBildirilenYaz(son.id)" in bil, "aynı olay iki kez bildirilmez")
itme = bil[bil.index("static void itmeGeldi("):bil.index("static void goster(")]
check(itme.index("izinVar(app)") < itme.index("yeniOlaylar("), "Android 13+ izin yoksa ağa çıkmadan sessizce çıkar")
check("depo.bildirimAcik()" in itme and "depo.oturumVar()" in itme, "oturum ve bildirim ayarı denetlenir")
check('"android.permission.POST_NOTIFICATIONS"' in bil and "Build.VERSION.SDK_INT < 33" in bil, "izin denetimi 13+")

ms = (ROOT / "app/src/main/java/ZeytinMessagingService.java").read_text(encoding="utf-8")
check('if("sira".equals(d.get("type"))) { siraBildirimi(d); return; }' in ms, "mesaj servisi: sira dalı duruyor")
check('if(!"meydan_reply".equals(d.get("type"))' in ms, "mesaj servisi: meydan_reply dalı duruyor")
check("PushRegistration.saveToken(token);" in ms and "SiraFcmKayit.yenile(this, token);" in ms, "onNewToken eski satırlar duruyor")
check("PatronBildirimKayit.yeniJeton(this, token);" in ms, "onNewToken patron kaydını yeniler")
check("if(PatronBildirim.TUR.equals(d.get(\"type\"))) {\n            PatronBildirim.itmeGeldi(this);" in ms,
      "mesaj servisi: patron_olay → PatronBildirim.itmeGeldi (iletiden veri okunmaz)")
check(ms.index('"sira".equals(d.get("type"))') < ms.index("PatronBildirim.TUR") < ms.index('"meydan_reply"'), "patron dalı sira ile meydan arasında")

kayit = read("PatronBildirimKayit.java")
check("FirebaseMessaging.getInstance().getToken()" in kayit and "istemci.cihazKaydet(fcm, gece)" in kayit, "kayıt: jeton alınıp /patron/cihaz'a")
check("depo.bildirimAcik()" in kayit and "PatronBildirim.izinVar(c)" in kayit, "kayıt yalnız bildirim açık ve izin varken")
check("istemci.cihazSil(fcm)" in kayit, "kapatma/çıkış: DELETE /patron/cihaz")

pe = read("PatronEkran.java")
cik = pe[pe.index("static void cikis(Activity a)"):pe.index("private static void bildirimKaydiniSil(")]
check(cik.index("bildirimKaydiniSil(depo, istemci);") < cik.index("istemci.cikis();") < cik.index("depo.cikis();"),
      "çıkış: önce DELETE /patron/cihaz, sonra oturum kapatma ve yerel temizlik")
check("finally" in cik and "PatronBildirim.kapat(a);" in cik, "çıkış: DELETE başarısızsa da sürer, bildirim kaldırılır")
sil = pe[pe.index("private static void bildirimKaydiniSil("):]
check("catch (PatronYanit.Hata h)" in sil, "çıkışta DELETE hatası yutulur")

ayar = read("PatronBildirimAyarActivity.java")
check('"Gece de bildir (22:00–05:00)"' in ayar and "depo.geceBildir()" in ayar, "ayar: gece seçeneği")
check('{"", "30", "60", "90", "120"}' in ayar and '{"Kapalı", "30 dk", "60 dk", "90 dk", "120 dk"}' in ayar, "ayar: hat Kapalı/30/60/90/120")
check("istemci.hatEsigiYaz(yeni)" in ayar, "ayar: hat → /patron/ayar")
check("requestPermissions(new String[] {IZIN}, IZIN_ISTEGI)" in ayar, "ayar: açarken 13+ izin istenir")
kapa = ayar[ayar.index("private void acikDegisti("):ayar.index("public void onRequestPermissionsResult(")]
check("PatronBildirimKayit.silArkaPlanda(depo, istemci)" in kapa, "ayar: kapatınca DELETE /patron/cihaz")
check("hata.getMessage()" in ayar, "ayar: ağ hatası mevcut eşlemeyle gösterilir")
more = ui[ui.index("public static void more"):]
check('"Bildirimler",' in more and "new Intent(a, PatronBildirimAyarActivity.class)" in more, "Daha Fazla → Bildirimler")
check('"Makine durumu",' in more and "new Intent(a, PatronMakineActivity.class)" in more, "Daha Fazla → Makine durumu")
check('<activity android:name=".PatronBildirimAyarActivity" android:exported="false" />' in manifest,
      "PatronBildirimAyarActivity manifestte, exported=false")
home = read("YaghaneHomeActivity.java")
check("PatronBildirimKayit.kaydet(this, false, null);" in home and "Boolean.FALSE.equals(k.cihazKayitli)" in home,
      "kokpit açılışında ve cihaz_kayitli false iken kayıt")
check("PatronBildirimKayit.kaydet(this, true, null);" in read("PatronGirisActivity.java"), "girişten sonra kayıt")
check("PatronBildirim.kapat(this);" in read("PatronOlaylarActivity.java"), "uyarılar açılınca bildirim kalkar")
check("PatronYanit.Tur.FCM_KAPALI" in read("PatronYanit.java") or "Tur.FCM_KAPALI" in read("PatronYanit.java"), "503 FCM_KAPALI eşlemesi")
# Jeton/çerez/olay içeriği log'a yazılmaz (YENI listesindeki log denetimi yeni dosyaları da kapsar).
check(not re.search(r"\bLog\.[a-z]\(|System\.(out|err)|printStackTrace", ms[ms.index("PatronBildirim.TUR") - 200:ms.index("PatronBildirim.TUR") + 200]),
      "mesaj servisi patron dalında log yok")

# ================================================================ T3b: olay metinleri
olay_m = read("OlayModel.java")
for kod, metin in [("CARI_DUZELTME", "Cari kaydı düzeltildi (ters kayıt)"), ("KASA_EZILDI", "Kasa kaydı aynı anda değiştirildi"),
                   ("KAPANIS_DEGISTI", "Gün sonu kapanışı değiştirildi"), ("STOK_UYARI", "Stok uyarısı"),
                   ("TARTIM_DEGISTI", "Tartım değiştirildi"),
                   ("BAKIM_UYARI", "Bakım zamanı yaklaşıyor"), ("ARIZA_KAYDI", "Arıza kaydı")]:
    check(('"' + kod + '"') in olay_m and ('"' + metin + '"') in olay_m, "olay metni: " + kod)
check(" tarife altı: " in olay_m and '" TL/kg (tarife "' in olay_m, "TARIFE_ALTI: uygulanan ve tarife TL/kg")
check("OlayModel.metin(son)" in read("PatronBildirim.java"), "bildirim aynı olay metnini kullanır")
# Yasaklı dosyalar bu işte değişmez (git diff denetimi rapor adımında; sürüm YD45 ile 16 oldu).
check("versionCode 16" in gradle, "versionCode 16 (YD45)")

# ================================================================ T5: yağ deposu, ambalaj ve pirina (salt okunur)
check('<activity android:name=".PatronDepoActivity" android:exported="false" />' in manifest, "PatronDepoActivity manifestte, exported=false")
check('"Yağ deposu",' in more and "new Intent(a, PatronDepoActivity.class)" in more, "Daha Fazla → Yağ deposu")
stok_govde = ist[ist.index("String depo()"):ist.index("// ---", ist.index("String depo()"))]
check('getir("/api/yaghane/depo' in stok_govde and 'getir("/api/yaghane/ambalaj' in stok_govde
      and 'getir("/api/yaghane/pirina' in stok_govde, "stok: /depo, /ambalaj ve /pirina yalnız getir (GET)")
check(not re.search(r"\.(post|put|patch|delete)\(", stok_govde) and "RequestBody" not in stok_govde, "stok bölümünde yazma çağrısı yok")
check("stokOnbellekYaz(String depoJson" in depo and "DepoModel" not in depo, "PatronDepo stok için yalnız ham JSON saklar")
check("model.bidonYesil != null" in read("PatronDepoActivity.java") and "AMB_BIDON_YESIL" in read("PatronDepoActivity.java"),
      "PatronDepoActivity: Yeşil bidon yalnız alan gelirse gösterilir")
psd = read("PatronStokDestek.java")
check("!k.kasaAcik" in psd and "depo.stokOnbellekSil()" in psd and '"DEPODAKİ YAĞ"' in psd, "PatronStokDestek kasa_acik=0 koruması ve kokpit kartı")
home_stok = home[home.index("private void stokGerekirseYenile()"):home.index("// ---", home.index("private void stokGerekirseYenile()"))]
check("!k.kasaAcik" in home_stok and "depo.stokOnbellekSil()" in home_stok
      and home_stok.index("!k.kasaAcik") < home_stok.index("SiraPatronIstemci.calistir("), "Kokpit: kasa kapalıyken stok uçlarına istek atılmaz")
for name in ["DepoModel.java", "OlayStokMetin.java", "PatronStokDestek.java", "PatronDepoActivity.java"]:
    t5_text = read(name)
    check(not re.search(r"SharedPreferences|getSharedPreferences|putString|openFileOutput|FileOutputStream|FileWriter|"
                        r"SQLiteDatabase|DatabaseHelper|Files\.write", t5_text), name + ": diske veri yazmaz")
    check("YaghaneFinance" not in t5_text and "YaghaneQueue" not in t5_text and "YaghaneWebBridge" not in t5_text, name + ": yerel kasa/köprü yok")

# ================================================================ T9: dönem raporları (salt okunur)
check('<activity android:name=".PatronRaporActivity" android:exported="false" />' in manifest, "PatronRaporActivity manifestte, exported=false")
check('"Raporlar",' in more and "new Intent(a, PatronRaporActivity.class)" in more, "Daha Fazla → Raporlar")
rapor_govde = ist[ist.index("String rapor("):ist.index("private Request.Builder oturumlu")]
check('getir(yol)' in rapor_govde and '"/api/yaghane/rapor' in rapor_govde
      and 'getir("/api/yaghane/kasa?bas="' in rapor_govde
      and 'getir("/api/yaghane/depo?bas="' in rapor_govde
      and 'getir("/api/yaghane/pirina?bas="' in rapor_govde, "rapor: tüm uçlar yalnız getir (GET)")
check(not re.search(r"\.(post|put|patch|delete)\(", rapor_govde) and "RequestBody" not in rapor_govde, "rapor bölümünde yazma çağrısı yok")
check("raporOnbellekYaz(String donem, String raporJson" in depo and "RaporModel" not in depo, "PatronDepo rapor için yalnız ham JSON saklar")
rapor_act = read("PatronRaporActivity.java")
check("Arrays.fill(anahtar, (byte) 0)" in rapor_act and "PatronEkran.veriAnahtari(depo, k)" in rapor_act, "PatronRaporActivity veri anahtarını sıfırlar")
check("YaghaneUi.chooser(" in rapor_act and "RaporModel.donemEtiketi(" in rapor_act and "RaporModel.onbellekUyarMi(" in rapor_act,
      "PatronRaporActivity: yatay kaydırmalı dönem seçici, web düğme yazıları ve önbellek eşleşmesi")
check("model = null;" in rapor_act[rapor_act.index("onPause()"):], "PatronRaporActivity onPause sırasında bellekteki modeli temizler")
for name in ["RaporModel.java", "PatronRaporActivity.java"]:
    t9_text = read(name)
    check(not re.search(r"SharedPreferences|getSharedPreferences|putString|openFileOutput|FileOutputStream|FileWriter|"
                        r"SQLiteDatabase|DatabaseHelper|Files\.write", t9_text), name + ": diske veri yazmaz")
    check("YaghaneFinance" not in t9_text and "YaghaneQueue" not in t9_text and "YaghaneWebBridge" not in t9_text, name + ": yerel kasa/köprü yok")
    check('"/api/yaghane/' not in t9_text, name + ": doğrudan API yolu içermez")

# ================================================================ UX / ergonomi ve güvenlik düzeltmeleri
check("ViewCompat.setOnApplyWindowInsetsListener" in pe and "WindowInsetsCompat.Type.statusBars()" in pe
      and "WindowInsetsCompat.Type.navigationBars()" in pe and "WindowInsetsCompat.Type.ime()" in pe,
      "PatronEkran: edge-to-edge statusBars + navigationBars + ime")
giris_met = ist[ist.index("PatronYanit.Giris giris("):ist.index("String kokpit(")]
check(giris_met.index("if (!g.patron)") < giris_met.index("depo.oturumKaydet(cerez, g)"),
      "SiraPatronIstemci: !g.patron iken oturum kaydedilmeden hata dönülür")
check("TezgahQrUi.scan(" in parola and "ClipboardManager" in parola and "Typeface.MONOSPACE" in parola
      and "FabrikaAnahtari.PAROLA_UZUNLUK" in parola and "kaydet.setEnabled(hazir)" not in parola,
      "FabrikaParolaActivity: QR okut, pano, monospace, sayaç ve tıklanabilir kaydet uyarısı")
check("GIRIS_HATALI" in giris and "IME_ACTION_DONE" in giris,
      "PatronGirisActivity: şifre yalnız geçersiz girişte/başarıda temizlenir, IME_ACTION_DONE bağlı")
check("R.drawable.ic_op_note" in nav and "R.drawable.ic_patron_kasa" in nav and "ic_op_cloud" not in nav,
      "YaghaneUi.bottomNav: Defter ve Kasa çizgisel ikonları")
check("EK_BILDIRIMDEN" in olay and "onBackPressed()" in olay and "PatronEkran.kokpiteDon(this)" in olay
      and "PatronOlaylarActivity.EK_BILDIRIMDEN" in read("PatronBildirim.java"),
      "PatronOlaylarActivity: bildirimden açılınca geri basıldığında Kokpit'e döner")
check('VARSAYILAN_GUN_BASLANGIC = "05:00"' in read("CariModel.java"),
      "CariModel: gunAraligi varsayılan 05:00 iş günü sınırını kullanır")

# ================================================================ YD45 İş 4: patron ekranlarında işaretsiz sıfır
check("PatronBicim.yonluTl(" in pke and "PatronBicim.girisCikisTl(" in pke
      and '"+" + CariModel.' not in pke and '"−" + CariModel.' not in pke,
      "YD45 İş 4: PatronKasaEkran Giren/Çıkan ve ödeme şekli satırları PatronBicim kullanır")
check("PatronBicim.yonluLt(" in rapor_act and "PatronBicim.isaretliLt(" in rapor_act
      and "PatronBicim.girisCikisLt(" in rapor_act
      and '"+" + RaporModel.ltYaz(' not in rapor_act and '"−" + RaporModel.ltYaz(' not in rapor_act,
      "YD45 İş 4: PatronRaporActivity tank giriş/çıkış/net/tür satırları PatronBicim kullanır")
check("PatronBicim.yonluTutar(" in ure and '"−" + CariModel.tutarYaz(' not in ure,
      "YD45 İş 4: PatronUreticiActivity ekstre alacağı PatronBicim kullanır")

print("PASS: %d patron kokpiti bağlantı/güvenlik denetimi" % checks)
