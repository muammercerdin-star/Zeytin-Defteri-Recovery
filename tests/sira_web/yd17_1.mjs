// YD17.1 web testleri (K1–K10 kullanılabilirlik düzeltmeleri).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

const KH = await yukle("kasaHesap.js");

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

// ---------------------------------------------------------------- K1: Dünden kalan para (açılış devri)
{
  const GUN = "2026-12-20";
  esit(KH.acilisOpu(GUN), "kasa_acilis|2026-12-20", "K1 acilisOpu biçimi");
  esit(KH.acilisDevriNesnesi(250000, "elle"), { nesne: { devir_kurus: 250000, kaynak: "elle" } }, "K1 elle devir nesnesi");
  esit(KH.acilisDevriNesnesi(0, "onay"), { nesne: { devir_kurus: 0, kaynak: "onay" } }, "K1 0 TL onaylı devir geçerli");
  check(Boolean(KH.acilisDevriNesnesi(-100, "elle").hata), "K1 negatif devir reddedilir");

  // Kayıtlı açılış devri önceliklidir; yoksa önceki günün sayılan nakdi gelir
  const onceki = [{ gun: "2026-12-19", sayilan_kurus: 180000, cozulemedi: false }];
  const dOnceki = KH.gunDevriBul(null, onceki, GUN);
  esit([dOnceki.devir, dOnceki.kaynak], [180000, "kapanis"], "K1 önceki gün kapatıldıysa sayılan nakit devralınır");

  const kayitli = { gun: GUN, devir_kurus: 250000, cozulemedi: false };
  const dAcilis = KH.gunDevriBul(kayitli, onceki, GUN);
  esit([dAcilis.devir, dAcilis.kaynak], [250000, "acilis"], "K1 kaydedilen açılış devri önceliklidir");

  const dBozuk = KH.gunDevriBul({ gun: GUN, cozulemedi: true }, onceki, GUN);
  esit(dBozuk.cozulemedi, true, "K1 çözülemeyen açılış devri gizlenmez");

  const t = KH.gunToplami([
    { yon: "G", tutar_kurus: 300000, sekil: "nakit", iptal: 0 },
    { yon: "C", tutar_kurus: 50000, sekil: "nakit", iptal: 0 },
  ]);
  esit(KH.kasadakiNakit(dAcilis, t), 500000, "K1 kaydedilen devir kasadaki nakite hemen yansır (2500+3000-500=5000 TL)");

  // Kasa sayfası en üstünde Dünden kalan para + Kaydet, v6Para #gunsonu yönlendirmesi kalktı
  const kd = oku(js, "kasaDefteri.js");
  check(kd.includes("function acilisDevriKarti("), "K1 kasaDefteri.js acilisDevriKarti tanımı");
  check(kd.includes('"Dünden kalan para:"') && kd.includes('"kasa-acilis-tutar"') && kd.includes('"kasa-acilis-kaydet"'), "K1 Kasa sayfasında Dünden kalan para kutusu ve Kaydet düğmesi");
  check(kd.includes('api("/api/yaghane/kasa-acilis", "POST"') && kd.includes('kayitSifrele(veriAnahtari(), kisaAd(), "kasa_acilis"'), "K1 tarayıcıda şifreleyip /api/yaghane/kasa-acilis'e yazar");
  check(kd.includes("gostergeYenile(true)") && kd.includes("kasaGuncellendi"), "K1 kaydedilince Kasa ve Gösterge hemen güncellenir");
  const vp = oku(js, "v6Para.js");
  check(!vp.includes("Açılış devri gir / düzenle"), "K1 v6Para.js'teki #gunsonu yönlendirme linki kaldırıldı");
  check(oku(yag, "sw.js").includes('const SURUM = "zs-52";') && oku(js, "surum.js").includes('SURUM = "zs-52"'), "K1 sürüm zs-52");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD17.1 kullanılabilirlik (web)");
process.exit(bad ? 1 : 0);
