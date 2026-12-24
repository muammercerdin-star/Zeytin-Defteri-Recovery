// YD1 web testleri: Yönetim yetkisi kartı, salt okunur durum, kısıt açıkken pasif düğmeler, TV ad varsayılanı.
// Tarayıcı yok: saf işlevler + kaynak denetimi. Sabit örnekler; rastgele veri yok.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira/yaghane");
const Y = await import(join(web, "js/yetki.js"));
const TV = await import(join(web, "js/tv.js"));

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
const oku = (yol) => readFileSync(join(root, yol), "utf8");

// ---------------------------------------------------------------- 1) kısıt kararı (saf)
{
  esit(Y.yetkiKisitliMi(null), false, "veri yokken kısıt yok");
  esit(Y.yetkiKisitliMi({}), false, "yetki alanı yokken (eski sunucu) kısıt yok");
  esit(Y.yetkiKisitliMi({ yetki: { goc: false, yonetim_patron: 0, ben_patron: false } }), false, "göç yokken kısıt yok");
  esit(Y.yetkiKisitliMi({ yetki: { goc: true, yonetim_patron: 0, ben_patron: false } }), false, "0: ofiste kısıt yok (bugünkü)");
  esit(Y.yetkiKisitliMi({ yetki: { goc: true, yonetim_patron: 1, ben_patron: false } }), true, "1 + ofis: kısıtlı");
  esit(Y.yetkiKisitliMi({ yetki: { goc: true, yonetim_patron: 1, ben_patron: true } }), false, "1 + patron: kısıt yok");
  esit(Y.YETKI_MESAJI, "Bu ayarı yalnız patron değiştirebilir.", "pasif düğme notu");
}

// ---------------------------------------------------------------- 2) kart metni ve görünürlük
{
  const yok = Y.kartMetni({ goc: false, yonetim_patron: 0, ben_patron: true });
  check(yok.durum.includes("goc-yetki.sql") && yok.duzenlenir === false, "göç yokken kart açıklama verir, düzenlenmez");
  const ofis0 = Y.kartMetni({ goc: true, yonetim_patron: 0, ben_patron: false });
  esit([ofis0.durum, ofis0.duzenlenir], ["Şu an: ofis de yönetebilir (varsayılan).", false], "ofiste salt okunur (0)");
  const ofis1 = Y.kartMetni({ goc: true, yonetim_patron: 1, ben_patron: false });
  esit([ofis1.durum, ofis1.duzenlenir], ["Şu an: yönetim işleri yalnız patronda.", false], "ofiste salt okunur (1)");
  esit(Y.kartMetni({ goc: true, yonetim_patron: 0, ben_patron: true }).duzenlenir, true, "patron düzenler");
  esit(Y.kartGorunurMu({ yetki: { goc: true, yonetim_patron: 0, ben_patron: false } }, true), true, "yeni görünümde kart hep görünür");
  esit(Y.kartGorunurMu({ yetki: { goc: true, yonetim_patron: 0, ben_patron: false } }, false), false, "eski görünüm + ofis + 0: kart yok (ekran bugünkü gibi)");
  esit(Y.kartGorunurMu({ yetki: { goc: false, yonetim_patron: 0, ben_patron: true } }, false), false, "eski görünüm + göç yok: kart yok");
  esit(Y.kartGorunurMu({ yetki: { goc: true, yonetim_patron: 0, ben_patron: true } }, false), true, "eski görünüm + patron: kart var");
  esit(Y.kartGorunurMu({ yetki: { goc: true, yonetim_patron: 1, ben_patron: false } }, false), true, "eski görünüm + kısıt açık: kart (salt okunur) var");
}

// ---------------------------------------------------------------- 3) pasif olan / açık kalan denetimler
{
  const kaplar = Y.KISITLI_KAPLAR.map((h) => h.kap);
  esit(kaplar, ["#ayar-form", "#kullanici-form", "#kullanici-liste", "#anahtar-icerik", "#kasa-ayar-kart", "#kantar-ayar-kart", "#bakim-ayar-kart", "#istasyon-kart", "#kabul-ayar-kart", "#sms-ayar-kart", "#bakim-kap"], "kısıtlı kaplar");
  const html = oku("web/sira/yaghane/ofis.html");
  const js = ["ofis.js", "kasa.js", "kantarPanel.js", "bakim.js", "ofisIstasyon.js", "kabulPanel.js", "sms.js"].map((d) => oku("web/sira/yaghane/js/" + d)).join("\n");
  for (const k of kaplar) {
    const id = k.slice(1);
    check(html.includes('id="' + id + '"') || js.includes('.id = "' + id + '"'), "kap gerçekten var: " + k);
  }
  check(js.includes('anahtar.id = kap === kp.eskiAyarKap ? "kantar-ayar-dugme-eski" : "kantar-ayar-dugme";'), "eski görünüm kantar düğmesi kimliği");
  check(js.includes('ekle.id = "bakim-makine-ekle";') && js.includes('dugme("Düzenle", "panel-bakim-mini"'), "makine ekle ve Düzenle düğmeleri");
  const listeHedef = Y.KISITLI_KAPLAR.find((h) => h.kap === "#kullanici-liste");
  esit(listeHedef.denetim, '.kullanici-satir:not([data-ben="1"]) button', "kendi satırı (Şifre değiştir) açık kalır");
  const bakimHedef = Y.KISITLI_KAPLAR.find((h) => h.kap === "#bakim-kap");
  check(!bakimHedef.denetim.includes("bakim-sayac-ac") && !bakimHedef.denetim.includes("bakim-yeni-odak") && !bakimHedef.denetim.includes("bakim-kaydet"), "bakım sayacı ve bakım kaydı serbest");
  esit(Y.anahtarDugmesiKisitliMi("Fabrika anahtarı oluştur", false), true, "anahtar oluştur pasif");
  esit(Y.anahtarDugmesiKisitliMi("Anahtarı yenile", true), true, "anahtar yenile pasif");
  esit(Y.anahtarDugmesiKisitliMi("Emin misin? Bugünkü isimler okunamaz olur, havuzcuya yeniden aktarman gerekir", true), true, "yenile onay metni de pasif");
  esit(Y.anahtarDugmesiKisitliMi("Havuzcu telefonuna aktar (QR / parola)", false), true, "YD39: anahtarı dışarı aktarma pasif");
  esit(Y.anahtarDugmesiKisitliMi("Kurtarma kartı", false), true, "YD39: kurtarma kartı pasif");
  esit(Y.anahtarDugmesiKisitliMi("Kurtarma kartını okut", false), false, "kurtarma kartını okutma açık");
  esit(Y.anahtarDugmesiKisitliMi("Kaydet", false), false, "parolayla anahtarı bu tarayıcıya yükleme açık");
  esit(Y.anahtarDugmesiKisitliMi("Gizle", false), false, "QR gizle açık");
  const ofisJs = oku("web/sira/yaghane/js/ofis.js");
  check(ofisJs.includes('const b = dugme("Anahtarı yenile", "tehlike", () => {'), "Anahtarı yenile tehlike sınıflı (ofis.js değişmedi)");
  check(ofisJs.includes('kutu.append(dugme("Fabrika anahtarı oluştur", "ana", () => anahtarOlustur(false)));'), "Fabrika anahtarı oluştur metni (ofis.js değişmedi)");
  const kaynak = oku("web/sira/yaghane/js/yetki.js");
  check(!/\.remove\(\)/.test(kaynak.replace("not.remove();", "").replace("kart.remove();", "")), "düğmeler gizlenmez/silinmez (yalnız kendi notu ve kartı)");
  check(!/classList\.add\("gizli"\)|hidden\s*=/.test(kaynak), "kısıtlı düğmeler gizlenmez, pasif olur");
  check(kaynak.includes("e.disabled = true;") && kaynak.includes('e.setAttribute("aria-disabled", "true");'), "pasif: disabled + aria-disabled");
  check(kaynak.includes("if (e.disabled) {\n    return;\n  }"), "uygulamanın kendi pasif düğmesine dokunulmaz (geri açarken bozulmaz)");
}

// ---------------------------------------------------------------- 4) bağlantılar, CSP, gizlilik, sw
{
  const ofisJs = oku("web/sira/yaghane/js/ofis.js");
  check(ofisJs.includes('import { yetkiCiz } from "./yetki.js";'), "ofis.js yetki.js'i içe aktarır");
  // YD19 (Ç1): /gun cevabı veriUygula(govde, cevrimdisi) ile işlenir; ad r.body → govde.
  check(ofisJs.includes("  await kantarVerisi(govde, durum.anahtarDurumu);\n  yetkiCiz(govde, yukle);\n"), "her /gun yüklemesinden sonra yetkiCiz");
  check(ofisJs.includes('    satir.dataset.ben = k.ben ? "1" : "0";\n'), "kullanıcı satırı kendi hesabını işaretler");
  const html = oku("web/sira/yaghane/ofis.html");
  check(html.includes('<link rel="stylesheet" href="/yaghane/yetki.css">'), "ofis.html yetki.css bağlar");
  check(!/ style=|<style/.test(html), "ofis.html satır içi stil yok");
  const kaynak = oku("web/sira/yaghane/js/yetki.js");
  check(!/\.style\b|innerHTML|insertAdjacentHTML|eval\(|new Function/.test(kaynak), "yetki.js satır içi stil / HTML enjeksiyonu yok");
  check(!/console\.|localStorage|sessionStorage|fetch\(/.test(kaynak), "yetki.js log, depolama ya da doğrudan istek yok");
  const istekler = kaynak.match(/api\("[^"]+"/g) || [];
  esit(istekler, ['api("/api/yaghane/ayar"'], "yetki.js tek istek: PUT /ayar (yonetim_patron)");
  check(kaynak.includes('{ yonetim_patron: deger }'), "gövdede yalnız yonetim_patron");
  check(!/kasa|teslim|tahsilat|masraf|kapanis/.test(kaynak.replace(/kasa\/kantar\/bakım\/SMS|kasa-ayar-kart|\(sıra, teslim, kasa, masraf, gün sonu, duraklatma\)/g, "")), "yetki.js para işlemine dokunmaz");
  const css = oku("web/sira/yaghane/yetki.css");
  check(!/body|html\s*\{|^\s*button|^\s*input/m.test(css), "yetki.css genel öğeleri değiştirmez");
  check(css.includes('html.yetki-yalniz-patron [data-yetki-pasif="1"]'), "pasif görünüm yalnız kısıt açıkken");
  const sw = oku("web/sira/yaghane/sw.js");
  check(sw.includes('"/yaghane/yetki.css"') && sw.includes('"/yaghane/js/yetki.js"'), "sw önbellek listesinde yetki dosyaları");
  check(/const SURUM = "zs-\d+";/.test(sw), "sw SURUM zs-NN");
  const havuzcu = oku("web/sira/yaghane/havuzcu.html") + oku("web/sira/yaghane/js/havuzcu.js");
  check(!havuzcu.includes("yetki"), "havuzcu ekranı yetki koduna bağlı değil");
}

// ---------------------------------------------------------------- 5) TV: tam ad varsayılanı KAPALI (kısaltılmış ad)
{
  esit(TV.tvAyarOku(null).tamAd, false, "TV: kayıt yokken tam ad kapalı");
  esit(TV.tvAyarOku("").tamAd, false, "TV: boş kayıtta tam ad kapalı");
  esit(TV.tvAyarOku("bozuk{").tamAd, false, "TV: bozuk kayıtta tam ad kapalı");
  esit(TV.adSecimi("Ayşe Demir", TV.tvAyarOku(null).tamAd, "4821"), "Ayşe D.", "TV: varsayılan ayarla ad kısaltılır");
  const tvHtml = oku("web/sira/yaghane/tv.html");
  check(tvHtml.includes('<input type="checkbox" id="ayar-tam-ad">') && !/id="ayar-tam-ad"[^>]*checked/.test(tvHtml), "TV: Tam ad göster kutucuğu varsayılan işaretsiz");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD1 yönetim yetkisi (web)");
if (bad) {
  process.exit(1);
}
