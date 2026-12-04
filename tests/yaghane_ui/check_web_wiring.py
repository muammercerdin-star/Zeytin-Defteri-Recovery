"""İş Emri #03: Aktif Yağhane'nin bilgisayar bağlantısı bağlantıları ve imza stub'larının gerçek koda uygunluğu.

Stub'lar yalnız derleme denetimi içindir; burada her stub imzasının gerçek sınıfta aynen bulunduğu doğrulanır
(gerçek sınıf değişip stub eskirse bu denetim düşer).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "app/src/main/java/com/zeytindefteri/app"
STUBS = ROOT / "tests/yaghane_ui/stubs/app"
checks = 0


def check(value, what):
    global checks
    checks += 1
    if not value:
        print("BAŞARISIZ: " + what)
        sys.exit(1)


def flat(text):
    return re.sub(r"\s+", " ", text)


home = (APP / "YaghaneHomeActivity.java").read_text(encoding="utf-8")
resume = home[home.index("protected void onResume()"):home.index("protected void onPause()")]
check("TezgahWebReadyService.prepare(this);" in resume, "onResume: TezgahWebReadyService.prepare(this)")
check("TezgahWebService.review(this, owner);" in resume, "onResume: TezgahWebService.review(this, owner)")
check("web.start();" in resume, "onResume: canlı yoklama başlar")
check("web.pause();" in home, "onPause: canlı yoklama durur")
check("web.permissionResult(" in home, "bildirim izni köprüye iletilir")
check("web.connect()" in home and "web.row()" in home, "satır canlı durum + dokununca bağlan")
check("bir sonraki adımda" not in home, "eski 'bir sonraki adımda' yazısı kalktı")

bridge = (APP / "YaghaneWebBridge.java").read_text(encoding="utf-8")
check("TezgahQrUi.scan(" in bridge and "TezgahWebService.launch(" in bridge, "QR okut → eşleştir")
check("TezgahWebLink.row(" in bridge, "durum satırı TezgahWebLink.row ile")
check("handler.postDelayed(this, 1000)" in bridge, "1 saniyelik yoklama")
check("TezgahHomeActivity" not in home, "YaghaneHomeActivity Tezgâh ekranını açmaz")

for name in ["TezgahWebService", "TezgahWebReadyService"]:
    text = (APP / (name + ".java")).read_text(encoding="utf-8")
    check("new Intent(this, YaghaneWebBridge.home(this))" in text, name + ": bildirim yağhane rolünü kendi ekranına açar")
    check("new Intent(this, TezgahHomeActivity.class)" not in text, name + ": sabit Tezgâh hedefi kalmadı")

signature = re.compile(r"public (?:static )?(?:synchronized )?[\w.<>\[\]]+ \w+\([^)]*\)(?: throws \w+)?")
for stub in sorted(STUBS.glob("TezgahWeb*.java")) + [STUBS / "TezgahQrUi.java"]:
    real = flat((APP / stub.name).read_text(encoding="utf-8"))
    real = real.replace("( ", "(").replace(" )", ")").replace(",", ", ").replace(",  ", ", ")
    for sig in signature.findall(flat(stub.read_text(encoding="utf-8"))):
        norm = sig.replace("android.app.", "").replace("android.content.", "")
        norm = norm.replace("TezgahWebPhone.Qr", "TezgahWebPhone.Qr")
        compact = re.sub(r"\s+", "", norm)
        check(compact in re.sub(r"\s+", "", real), stub.name + " stub imzası gerçek sınıfta: " + sig)

print("PASS: %d yağhane bağlantı/imza denetimi" % checks)
