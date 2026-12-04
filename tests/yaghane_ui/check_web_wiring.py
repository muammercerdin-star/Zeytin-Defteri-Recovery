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
# Faz 2 (docs/yaghane-mimari.md I): Aktif Yağhane → Patron Kokpiti. "Kantar Tartımı & Sıra Başlat" ve
# "Bilgisayara bağlan · Kantar & TV yayını" kokpitten kalktı; köprü ve yerel kuyruk kokpitte kullanılmaz.
# YaghaneWebBridge / TezgahWebMill sınıfları Faz 6'ya kadar durur (aşağıdaki köprü denetimleri sürer).
check("YaghaneWebBridge" not in home, "Faz 2: kokpit YaghaneWebBridge kullanmaz")
check("YaghaneQueue" not in home and "YaghaneFinance" not in home, "Faz 2: kokpit yerel kuyruk/kasa kullanmaz")
check("Kantar Tartımı" not in home and "Sıra Başlat" not in home, "Faz 2: 'Kantar Tartımı & Sıra Başlat' kalktı")
check("Bilgisayara bağlan" not in home and "TezgahWebService" not in home, "Faz 2: 'Bilgisayara bağlan' satırı kalktı")
check("istemci.kokpit(" in home and "YENILEME_MS = 30_000L" in home, "Faz 2: kokpit sunucudan 30 sn'de bir yenilenir")
pause = home[home.index("protected void onPause()"):]
check("removeCallbacks(periyodik)" in pause, "Faz 2: ekrandan çıkınca yenileme durur")
check("UserRole.opensMill(role, view, explicitTarget)" in home, "MILL rolünün açılış yönlendirmesi aynen kalır")
check("bir sonraki adımda" not in home, "eski 'bir sonraki adımda' yazısı kalktı")

bridge = (APP / "YaghaneWebBridge.java").read_text(encoding="utf-8")
check("TezgahQrUi.scan(" in bridge and "TezgahWebService.launch(" in bridge, "QR okut → eşleştir")
check("TezgahWebLink.row(" in bridge, "durum satırı TezgahWebLink.row ile")
check("handler.postDelayed(this, 1000)" in bridge, "1 saniyelik yoklama")
check("TezgahHomeActivity" not in home, "YaghaneHomeActivity Tezgâh ekranını açmaz")
check("return YaghaneHomeActivity.class;" in bridge, "web bildirimi yağhane rolünü kokpite açar")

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
