// T11 otomatik SMS web saf modül testleri: sabit IV ile şifreli paket üretimi ve AAD doğrulaması,
// sms_acik=0 iken gizlilik ve şifresiz kalma, şablon önizleme, numarasız durum özeti, Dikkat uyarısı, CSP/sw denetimi.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const js = join(web, "yaghane/js");

const A = await import(join(js, "anahtar.js"));
const T = await import(join(js, "telefon.js"));
const S = await import(join(js, "smsHesap.js"));
const Z = await import(join(js, "ozet.js"));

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

const SIR = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
const IV = new Uint8Array([21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);
const KISA = "ortahan";
const vKey = await A.veriAnahtari(SIR, KISA);

// ---------------------------------------------------------------- 1) Telefon normalleştirme + şifreleme AAD
esit(T.telefonDuzelt("0532 111 22 33"), "905321112233", "05xx formatı normalleşir");
esit(T.telefonDuzelt("+90 532 111 22 33"), "905321112233", "+90 formatı normalleşir");
esit(T.telefonDuzelt("5321112233"), "905321112233", "10 haneli 5xx normalleşir");
esit(T.telefonDuzelt("12345"), null, "geçersiz numara null");

// sms_acik=0 veya izin yok iken asla şifrelemez
const kapaliSonuc = await S.smsKayitGovdesi({
  yaghaneId: 3,
  siraId: 44,
  tel: "0532 111 22 33",
  izinVerildi: true,
  acik: false,
  veriAnahtari: vKey,
  kisaAd: KISA,
  iv: IV,
});
esit(kapaliSonuc, null, "sms_acik=0 iken gövde üretilmez");

const izinsizSonuc = await S.smsKayitGovdesi({
  yaghaneId: 3,
  siraId: 44,
  tel: "0532 111 22 33",
  izinVerildi: false,
  acik: true,
  veriAnahtari: vKey,
  kisaAd: KISA,
  iv: IV,
});
esit(izinsizSonuc, null, "üretici izni yokken gövde üretilmez");

const hataliTel = await S.smsKayitGovdesi({
  yaghaneId: 3,
  siraId: 44,
  tel: "123",
  izinVerildi: true,
  acik: true,
  veriAnahtari: vKey,
  kisaAd: KISA,
  iv: IV,
});
check(Boolean(hataliTel && hataliTel.hata), "geçersiz numarada hata döner");

const kayit = await S.smsKayitGovdesi({
  yaghaneId: 3,
  siraId: 44,
  tel: "0532 111 22 33",
  izinVerildi: true,
  acik: true,
  veriAnahtari: vKey,
  kisaAd: KISA,
  iv: IV,
});
esit(kayit.govde.sira_id, 44, "sira_id doğru");
esit(kayit.govde.paketler.length, 2, "SIRA_YAKLASTI ve SIKIM_BITTI paketleri üretilir");

const opYak = S.smsOpId(3, 44, "SIRA_YAKLASTI");
esit(opYak, "sms:3:44:SIRA_YAKLASTI", "op_id kalıbı doğru");
const pktYak = kayit.govde.paketler[0];
check(pktYak.tel_sifreli.startsWith("1.") && !pktYak.tel_sifreli.includes("5321112233"), "paket 1. biçiminde ve düz numara yok");
esit(await A.kayitCoz(vKey, KISA, "sms_kuyruk", opYak, pktYak.tel_sifreli), { tel: "905321112233" }, "doğru AAD (sms_kuyruk + op_id) ile çözülür");
esit(await A.kayitCoz(vKey, KISA, "sms_kuyruk", "sms:3:45:SIRA_YAKLASTI", pktYak.tel_sifreli), null, "yanlış op_id ile çözülmez");
esit(await A.kayitCoz(vKey, KISA, "cari_hareket", opYak, pktYak.tel_sifreli), null, "yanlış tablo adı ile çözülmez");
esit(await A.kayitCoz(vKey, "baska", "sms_kuyruk", opYak, pktYak.tel_sifreli), null, "yanlış kısa ad ile çözülmez");

// ---------------------------------------------------------------- 2) Görünürlük, şablonlar, son20 özeti
esit(S.smsIzinGorunurMu(null), false, "veri yokken UI gizli");
esit(S.smsIzinGorunurMu({}), false, "sms alanı yokken UI gizli");
esit(S.smsIzinGorunurMu({ sms: { acik: false } }), false, "sms_acik=0 iken UI gizli");
esit(S.smsIzinGorunurMu({ sms: { acik: true } }), true, "sms_acik=1 iken izin kutusu görünür");

const oniz = S.smsSablonOnizlemeleri("Örnek Yağhane", 3);
for (const tur of ["SIRA_YAKLASTI", "SIKIM_BITTI", "RANDEVU_HATIRLATMA"]) {
  check(
    oniz[tur].includes("Örnek Yağhane") &&
      oniz[tur].length <= 155 &&
      !oniz[tur].includes("kg") &&
      !oniz[tur].includes("TL") &&
      !oniz[tur].includes("905"),
    tur + " şablonu sade ve numarasız"
  );
}
check(oniz.SIRA_YAKLASTI.includes("3 kişi kaldı"), "SIRA_YAKLASTI eşik kişi sayısını gösterir");

const oz = S.smsDurumOzetiSatiri({
  sira_no: 12,
  kod: "4821",
  tur: "SIKIM_BITTI",
  durum: "GONDERILDI",
  saat: "14:25",
  tel: "905321112233",
  tel_sifreli: "1.gizli",
});
esit(oz, { siraYazi: "Sıra 12 (4821)", turYazi: "Sıkım bitti", durumYazi: "Gönderildi", saatYazi: "14:25", hataYazi: "" }, "son 20 özeti formatlanır");
check(!JSON.stringify(oz).includes("5321112233") && !JSON.stringify(oz).includes("1.gizli"), "son 20 özetinde numara yok");

// ---------------------------------------------------------------- 3) Dikkat uyarısı ve ozet.js uyumu
esit(S.smsDikkatUyarilari(null), [], "sms yokken Dikkat uyarısı yok");
esit(S.smsDikkatUyarilari({ sms: { acik: true, durdu: false } }), [], "durmamışken Dikkat uyarısı yok");
const dUyari = S.smsDikkatUyarilari({ sms: { acik: true, durdu: true } });
esit([dUyari.length, dUyari[0].tur, dUyari[0].baglanti.href], [1, "sms", "#ayarlar"], "durdu=true iken Dikkat uyarısı #ayarlar bağlantısı verir");

const bazVeri = { ayar: { duraklama: null }, sira: [], isabet: { n: 0, ort_mutlak_dk: 0 } };
esit(Z.dikkatUyarilari(bazVeri, "tamam", 1000), [], "ozet.dikkatUyarilari sms yokken eski çıktıyla birebir");
const durduVeri = { ...bazVeri, sms: { acik: true, durdu: true } };
esit(Z.dikkatUyarilari(durduVeri, "tamam", 1000).map((u) => u.tur), ["sms"], "ozet.dikkatUyarilari durdu=true iken sms uyarısı ekler");

// ---------------------------------------------------------------- 4) Köprü çalışma koşulu
const bazGun = { sms: { acik: true, durdu: false, kopru: false, saglayici_hazir: true, bekleyen: 2 } };
esit(S.kopruCalismaliMi(bazGun, false, false), true, "köprü uygun koşullarda çalışır");
esit(S.kopruCalismaliMi(bazGun, true, false), false, "sayfa gizliyken köprü çalışmaz");
esit(S.kopruCalismaliMi(bazGun, false, true), false, "meşgulken köprü çalışmaz");
esit(S.kopruCalismaliMi({ sms: { ...bazGun.sms, kopru: true } }, false, false), false, "harici SMS_KOPRU_URL varken tarayıcı köprüsü çalışmaz");
esit(S.kopruCalismaliMi({ sms: { ...bazGun.sms, bekleyen: 0 } }, false, false), false, "bekleyen=0 iken çalışmaz");
esit(S.kopruCalismaliMi({ sms: { ...bazGun.sms, durdu: true } }, false, false), false, "durmuşken çalışmaz");

// ---------------------------------------------------------------- 5) Statik CSP / saflık / sw.js / panel.css denetimi
const shKaynak = readFileSync(join(js, "smsHesap.js"), "utf8");
const sKaynak = readFileSync(join(js, "sms.js"), "utf8");
const cssKaynak = readFileSync(join(web, "yaghane/panel.css"), "utf8");
const swKaynak = readFileSync(join(web, "yaghane/sw.js"), "utf8");
check(!/document|window|localStorage|fetch\(/.test(shKaynak), "smsHesap.js saf (DOM, depolama, fetch yok)");
check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(sKaynak), "sms.js satır içi stil ve HTML kullanmaz (CSP)");
check(cssKaynak.includes("html.yeni-panel .panel-sms-ayar"), "panel.css SMS stilleri yalnız html.yeni-panel altında");
check(swKaynak.includes('"/yaghane/js/smsHesap.js"') && swKaynak.includes('"/yaghane/js/sms.js"'), "sw.js DOSYALAR listesinde smsHesap.js ve sms.js var");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " T11 otomatik SMS (web)");
process.exit(bad ? 1 : 0);
