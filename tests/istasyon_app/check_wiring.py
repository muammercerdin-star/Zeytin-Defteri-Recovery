#!/usr/bin/env python3
"""YD13 (APK 1.7-A) manifest, WebView güvenliği, eslesme.js eşliği ve gizlilik statik denetimleri."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "app/src/main/java/com/zeytindefteri/app"
NS = "{http://schemas.android.com/apk/res/android}"
checks = 0


def check(cond, label):
    global checks
    checks += 1
    if not cond:
        print("FAIL:", label)
        sys.exit(1)


def read_app(name):
    return (APP / name).read_text(encoding="utf-8")


# 1. Manifest denetimleri (Seçenek B: CAMERA izni yok; tüm yeni ekranlar exported=false; IstasyonActivity yön kilitsiz)
manifest_text = (ROOT / "app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
manifest = ET.fromstring(manifest_text)
perms = [e.attrib.get(NS + "name", "") for e in manifest.findall("uses-permission")]
check("android.permission.CAMERA" not in perms, "Seçenek B: manifest'te CAMERA izni yok")

activities = {}
for act in manifest.find("application").findall("activity"):
    activities.setdefault(act.attrib.get(NS + "name", ""), []).append(act)

for name in [".YaghaneSecimActivity", ".IstasyonKurActivity", ".IstasyonActivity"]:
    found = activities.get(name, [])
    check(len(found) == 1, name + " manifest'te tam bir kez tanımlı")
    check(found[0].attrib.get(NS + "exported") == "false", name + " exported=false")
    check(len(found[0].findall("intent-filter")) == 0, name + " intent-filter yok")

ist_act = activities[".IstasyonActivity"][0]
check(NS + "screenOrientation" not in ist_act.attrib, "IstasyonActivity yön kilitsiz (tablet dikey/yatay)")
check("orientation" in ist_act.attrib.get(NS + "configChanges", "")
      and "screenSize" in ist_act.attrib.get(NS + "configChanges", ""),
      "IstasyonActivity yön değişiminde WebView korunur")

# 2. web/sira/yaghane/js/eslesme.js ↔ IstasyonQr.java belirteç/gizli kuralı eşlik denetimi
eslesme = (ROOT / "web/sira/yaghane/js/eslesme.js").read_text(encoding="utf-8")
qr_java = read_app("IstasyonQr.java")
m_js = re.search(r"const\s+PARCA_DESENI\s*=\s*/\^(.+?)\$/\s*;", eslesme)
m_java = re.search(r'static\s+final\s+String\s+PARCA_DESENI\s*=\s*"([^"]+)"\s*;', qr_java)
check(m_js is not None and m_java is not None, "eslesme.js ve IstasyonQr.java içinde PARCA_DESENI tanımlı")
check(m_js.group(1) == m_java.group(1),
      f"eslesme.js ({m_js.group(1)}) ile IstasyonQr ({m_java.group(1)}) belirteç/gizli kuralı birebir aynı")
check(m_java.group(1) == "[A-Za-z0-9_-]{43}", "PARCA_DESENI tam [A-Za-z0-9_-]{43}")
check('"/kur/#d="' in eslesme and 'KUR_YOLU = "/kur/"' in qr_java, "davet yolu iki tarafta da /kur/#d=")

# 3. IstasyonActivity WebView güvenliği, E1, E2, E3, Seçenek B ve S6 (köprü yok)
ist = read_app("IstasyonActivity.java")
ist_kod = re.sub(r"//[^\n]*|/\*.*?\*/", "", ist, flags=re.S)
for ayar in [
    "s.setJavaScriptEnabled(true);",
    "s.setDomStorageEnabled(true);",
    "s.setAllowFileAccess(false);",
    "s.setAllowContentAccess(false);",
    "s.setAllowFileAccessFromFileURLs(false);",
    "s.setAllowUniversalAccessFromFileURLs(false);",
    "s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);",
    "s.setSafeBrowsingEnabled(true);",
    "s.setGeolocationEnabled(false);",
    "s.setSupportMultipleWindows(false);",
    "s.setJavaScriptCanOpenWindowsAutomatically(false);",
    "s.setTextZoom(100);",
    "cerez.setAcceptThirdPartyCookies(w, false);",
    "WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON",
]:
    check(ayar in ist_kod, "IstasyonActivity güvenlik/kiosk ayarı: " + ayar)

check("addJavascriptInterface" not in ist_kod, "S6: WebView'de addJavascriptInterface yok")
check("setWebContentsDebuggingEnabled" not in ist_kod, "WebView uzaktan hata ayıklama kapalı")
check("request.deny();" in ist_kod and "request.grant(" not in ist_kod,
      "Seçenek B: onPermissionRequest her şeyi reddeder")
check("handler.cancel();" in ist_kod and "handler.proceed(" not in ist_kod, "SSL hatası her zaman iptal edilir")
check("onRenderProcessGone(" in ist_kod and "webViewKurVeYukle(hedef);" in ist_kod and "return true;" in ist_kod,
      "E2: onRenderProcessGone WebView'i yeniden kurar ve true döner")
check('UA_ONEK = " ZeytinDefteriIstasyon/"' in qr_java
      and "IstasyonQr.kullaniciAjanEkle(s.getUserAgentString(), BuildConfig.VERSION_NAME)" in ist_kod,
      "E3: User-Agent sonuna yalnız ZeytinDefteriIstasyon/<sürüm> eklenir")
check("BackCompat.register(this, this::geriBasildi)" in ist_kod and "BackCompat.unregister(" in ist_kod
      and "KEYCODE_BACK" not in ist_kod, "Geri tuşu Android 13+ BackCompat ile kayıtlı, KEYCODE_BACK yok")
check('"Çıkmak için patron onayı gerekir"' in ist_kod, "S4: en baştayken patron onayı uyarısı")
geri_govde = ist_kod[ist_kod.index("private void geriBasildi()"):ist_kod.index("private void patronOnayiUyarisiGoster()")]
kurulum_dali = geri_govde[geri_govde.index("if (!IstasyonDepo.acikMi(this))"):geri_govde.index("if (anaCerceveHatasi")]
istasyon_dali = geri_govde[geri_govde.index("if (anaCerceveHatasi"):]
check("webView.goBack();" in kurulum_dali and "finish();" in kurulum_dali,
      "YD45 İş 2: kurulum aşamasında (!acikMi) goBack/finish davranışı korunur")
check("goBack(" not in istasyon_dali,
      "YD45 İş 2: istasyon modu açıkken geri tuşu goBack çağırmaz")
check("hataKatmani.getVisibility() == View.VISIBLE" in istasyon_dali
      and istasyon_dali.index("hataKatmani.getVisibility() == View.VISIBLE") < istasyon_dali.index("evaluateJavascript("),
      "YD45 İş 2: hata katmanı açıkken Escape gönderilmez, uyarı çıkar")
check("IstasyonQr.izinliAdresMi(webView.getUrl())" in istasyon_dali
      and istasyon_dali.index("IstasyonQr.izinliAdresMi(webView.getUrl())") < istasyon_dali.index("evaluateJavascript("),
      "YD45 İş 2: Escape yalnız izinli sira.zeytindefteri.tr adresinde gönderilir")
check("IstasyonCikis.GERI_ESCAPE_JS" in istasyon_dali and "IstasyonCikis.geriUyariGosterilsinMi(" in istasyon_dali,
      "YD45 İş 2: Escape olayı ve kesin-işlenmedi kararı IstasyonCikis üzerinden")
web_kantar = (ROOT / "web/sira/yaghane/js/kantarIstasyon.js").read_text(encoding="utf-8")
web_tek = (ROOT / "web/sira/yaghane/js/tekSeferGonder.js").read_text(encoding="utf-8")
cikis_js = read_app("IstasyonCikis.java")
check(all(("data-ki-eylem=" + e) in cikis_js and ('dataset.kiEylem = "' + e + '"') in web_kantar
          for e in ["vazgec-hayir", "vazgec", "k5-ana"])
      and "data-ts-eylem=vazgec-iptal" in cikis_js and 'dataset.tsEylem = "vazgec-iptal"' in web_tek
      and "kantar-istasyon-acik" in cikis_js and '"kantar-istasyon-acik"' in web_kantar,
      "YD45 İş 2: geri tuşunun bastığı kantar düğmeleri web'de aynı adla var")
kenar_govde = ist_kod[ist_kod.index("private void kenarBosluguKur()"):ist_kod.index("private LinearLayout hataKatmaniKur()")]
check("Build.VERSION.SDK_INT < 35" in kenar_govde
      and "WindowInsets.Type.displayCutout()" in kenar_govde
      and "WindowInsets.Type.ime()" in kenar_govde
      and "WindowInsets.Type.systemBars()" not in kenar_govde
      and "setBackgroundColor(YaghaneUi.BG)" in kenar_govde
      and "view.setPadding(centik.left, centik.top, centik.right, ime.bottom);" in kenar_govde
      and "requestApplyInsets();" in kenar_govde,
      "YD45 İş 3: Android 15+ displayCutout üst/yan boşluğu, koyu zemin ve klavye alt boşluğu")
check('"İnternet yok · tekrar deneniyor"' in ist_kod and "YENIDEN_DENE_MS = 10_000L" in ist_kod,
      "S4: çevrimdışı katman ve 10 sn otomatik yeniden deneme")
cikis_java = read_app("IstasyonCikis.java")
cikis_kod = re.sub(r"//[^\n]*|/\*.*?\*/", "", cikis_java, flags=re.S)
check("import android." not in cikis_kod, "YD45 İş 1: IstasyonCikis saf Java (android.* yok)")
check('"İstasyon modundan çık"' in cikis_kod
      and '"Bu cihaz fabrikadan çıkarılacak. Patronun bilgisi var mı?"' in cikis_kod
      and "CIKIS_DOKUNUS_ESIK = 5" in ist_kod, "S5: üst köşe 5 dokunuş onaylı çıkış")
check("zs_kuyruk" in cikis_kod and "zs_ofis_kuyruk" in cikis_kod and "OKUMA_ZAMAN_ASIMI_MS = 2_000L" in cikis_kod,
      "YD45 İş 1: iki kuyruk anahtarı ve 2 sn zaman aşımı")
check("IstasyonCikis.KUYRUK_SAYISI_JS" in ist_kod and "evaluateJavascript(" in ist_kod
      and "IstasyonCikis.onayKur(" in ist_kod and "IstasyonCikis.yenidenSorulmaliMi(" in ist_kod
      and "silmedenOnceYenidenOku(" in ist_kod,
      "YD45 İş 1: çıkış öncesi evaluateJavascript ile sayı okuma, iki aşamalı onay ve silmeden önce yeniden okuma")
iptal_govde = ist_kod[ist_kod.index("private void iptalIleCik()"):ist_kod.index("private void istasyondanCik(")]
check("istasyondanCik(" in iptal_govde and "kuyrukSayisiniOku(" not in iptal_govde
      and "evaluateJavascript(" not in iptal_govde,
      "YD45 İş 1: iptalIleCik kuyruk okumadan doğrudan siler")
check("pencereAcilabilirMi()" in ist_kod and "!isDestroyed()" in ist_kod and "etkinlikAcik" in ist_kod,
      "YD45 İş 1: ekran kapalı ya da Activity bitmişse geç gelen cevap pencere açmaz")
check("removeAllCookies(" in ist_kod and "WebStorage.getInstance().deleteAllData()" in ist_kod,
      "S5: çıkışta çerez ve WebStorage silinir")

# 4. Gizlilik: yeni sınıflarda log / Crashlytics yok; IstasyonDepo yalnız acik + son_yol yazar; yedek dışı
for sinif in ["IstasyonQr.java", "IstasyonCikis.java", "IstasyonDepo.java", "IstasyonKurActivity.java",
              "IstasyonActivity.java", "YaghaneSecimActivity.java"]:
    metin = read_app(sinif)
    kod = re.sub(r"//[^\n]*|/\*.*?\*/", "", metin, flags=re.S)
    check(not re.search(r"\bLog\.[a-z]\(|System\.(out|err)|printStackTrace|Crashlytics", kod),
          sinif + ": log / Crashlytics yazımı yok")

depo = read_app("IstasyonDepo.java")
check('PREF = "zd_istasyon"' in depo and "IstasyonQr.tamAdres(" in depo and "IstasyonQr.istasyonYoluCikar(" in depo,
      "IstasyonDepo yalnız doğrulanmış göreli istasyon yolunu yazar")
backup_full = (ROOT / "app/src/main/res/xml/push_backup_rules.xml").read_text(encoding="utf-8")
backup_extract = (ROOT / "app/src/main/res/xml/push_data_extraction_rules.xml").read_text(encoding="utf-8")
check('path="zd_istasyon.xml"' in backup_full and backup_extract.count('path="zd_istasyon.xml"') == 2,
      "zd_istasyon.xml Google yedeği ve cihaz aktarımından hariç")

# 5. Açılış akışı, S1, S2, S3, UpdateGate, sürüm ve yasal metin 2.8
welcome = read_app("WelcomeActivity.java")
check(welcome.index("IstasyonQr.baslangicHedefi(") < welcome.index("SplashIntroView.enabled(this)")
      and welcome.index("IstasyonQr.baslangicHedefi(") < welcome.index("FirebaseAuth.getInstance()"),
      "S5: istasyon modu açılışta SplashIntroView ve FirebaseAuth'tan önce yönlendirilir")

role = read_app("RoleActivity.java")
check('"Patron kokpiti ya da fabrika cihazı"' in role, "S1: RoleActivity 4. kart açıklaması")
check('"Fabrikadan kurulum kodu aldım"' in role, "S1: RoleActivity kurulum bağlantısı")
check("YaghaneSecimActivity.ac(this, firstRun, fromFeed)" in role, "S2: Yağhaneciyim → YaghaneSecimActivity")

welcome_xml = (ROOT / "app/src/main/res/layout/activity_welcome.xml").read_text(encoding="utf-8")
auth_xml = (ROOT / "app/src/main/res/layout/activity_auth_premium.xml").read_text(encoding="utf-8")
auth_vals = (ROOT / "app/src/main/res/values/auth_premium.xml").read_text(encoding="utf-8")
login_java = read_app("LoginActivity.java")
check("Fabrikadan kurulum kodu aldım" in welcome_xml and 'android:minHeight="48dp"' in welcome_xml,
      "S5: WelcomeActivity kurulum bağlantısı (>=48dp)")
check("Fabrikadan kurulum kodu aldım" in auth_vals and 'android:id="@+id/auth_factory_setup"' in auth_xml
      and 'android:visibility="gone"' in auth_xml[auth_xml.index("auth_factory_setup"):auth_xml.index("auth_factory_setup") + 400],
      "S5: LoginActivity kurulum bağlantısı XML'de gone (kayıt bütçesi korunur)")
check("btnFactorySetup.setVisibility(register ? View.GONE : View.VISIBLE);" in login_java,
      "LoginActivity kurulum bağlantısı yalnız Giriş Yap sekmesinde görünür")

secim = read_app("YaghaneSecimActivity.java")
for metin in ["Bu telefonu ya da tableti kim kullanacak?", "Fabrikanın sahibiyim",
              "Bu cihaz fabrikada çalışacak", '"Kantar"', '"Havuz"', '"Dolum"', '"Ofis"']:
    check(metin in secim, "S2 YaghaneSecimActivity metni: " + metin)

kur = read_app("IstasyonKurActivity.java")
check("TezgahQrUi.scan(" in kur and "Ofis paneli › Cihazlar › Cihaz ekle" in kur and "IstasyonQr.dogrula(" in kur,
      "S3 IstasyonKurActivity: Google Code Scanner, yardım metni ve doğrulama")
resim = read_app("IstasyonQrResim.java")
check("ACTION_GET_CONTENT" in kur and "IstasyonQrResim.oku(" in kur,
      "Galeriden seç: sistem seçicisi (izin yok) ve zxing ile okuma")
check("galeriSonucu" in kur and kur.index("IstasyonQrResim.oku(") < kur.index("qrOkundu(ham)"),
      "Galeriden okunan QR da aynı IstasyonQr.dogrula yolundan geçer")
check("QRCodeReader" in resim and "Log." not in resim and "SharedPreferences" not in resim,
      "IstasyonQrResim: yalnız zxing; log/tercih yazımı yok")

upd = read_app("UpdateGate.java")
check("activity instanceof IstasyonActivity" in upd
      and upd.index("decision == REQUIRED") < upd.index("activity instanceof IstasyonActivity"),
      "UpdateGate: IstasyonActivity'de yalnız OPTIONAL bastırılır, REQUIRED korunur")

gradle = (ROOT / "app/build.gradle").read_text(encoding="utf-8")
check("versionCode 16" in gradle and "versionName '1.7.1'" in gradle, "YD45: versionCode 16, versionName 1.7.1")
check("compileSdk 36" in gradle and "targetSdk 36" in gradle and "minSdk 24" in gradle, "SDK sınırları değişmedi")
legal = read_app("LegalDocuments.java")
check('VERSION = "2.8"' in legal, "Seçenek B: yasal metin sürümü 2.8 korundu")

print(f"PASS: {checks} YD13 istasyon manifest / güvenlik / eslesme.js eşlik denetimi")
