// Ortak test vektörü: web/sira/yaghane/js/anahtar.js'yi (ofis panelinin gerçek kodu) çalıştırıp sabit bir
// fabrika sırrından parola, iz ve şifreli adlar üretir. Java testleri (FabrikaAnahtariTest) bu JSON'u okuyup
// aynı sonucu bulduğunu doğrular. Kullanım: node vektor.mjs <anahtar.js yolu> <çıktı.json>
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , anahtarYolu, cikti] = process.argv;
if (!anahtarYolu || !cikti) {
  console.error("kullanım: node vektor.mjs <anahtar.js> <çıktı.json>");
  process.exit(2);
}
const A = await import(pathToFileURL(resolve(anahtarYolu)).href);

// Sabit sır (gerçek bir fabrikanın değil): 20 bayt 0x01..0x14.
const sir = Uint8Array.from({ length: A.SIR_BAYT }, (_, i) => i + 1);
// İkinci sır: yanlış anahtar denemesi için.
const baskaSir = Uint8Array.from({ length: A.SIR_BAYT }, (_, i) => 200 - i);
const kisaAd = "ortahan";
const baskaKisaAd = "kuzeyyag";

const parola = A.parolaYaz(sir);
const okunan = A.parolaOku(parola);
if (!okunan || Buffer.from(okunan).toString("hex") !== Buffer.from(sir).toString("hex")) {
  throw new Error("JS parolaOku kendi parolasını okuyamadı");
}

const adlar = [
  "Ayşe Öztürk",
  "Şükrü Çağlar İğdeli",
  "IĞDIR ılıca ŞEHRİ",
  "Ali",
  "Müjgân  Güleç\t", // fazla boşluklar adTemizle ile tek boşluğa iner
  "Hasan Hüseyin Gülümseroğulları Karaçalıoğlu Zeytinyağcıbaşı Değirmencioğulları Ç", // 80 bayta kesilir
];
const anahtar = await A.adAnahtari(sir, kisaAd);
const sifreliAdlar = [];
for (const ad of adlar) {
  const metin = await A.adSifrele(anahtar, kisaAd, ad);
  const cozulen = await A.adCoz(anahtar, kisaAd, metin);
  if (cozulen !== A.adTemizle(ad)) {
    throw new Error("JS adCoz kendi şifresini çözemedi");
  }
  sifreliAdlar.push({ ad: A.adTemizle(ad), metin });
}
// Başka fabrikanın (başka kısa ad) anahtarıyla şifrelenmiş ad: bu fabrikanın anahtarıyla çözülmemeli.
const baskaAnahtar = await A.adAnahtari(sir, baskaKisaAd);
const baskaFabrikaMetni = await A.adSifrele(baskaAnahtar, baskaKisaAd, "Ayşe Öztürk");

// Tek harfi yanlış parola (denetim harfi yakalamalı) ve elle yazılmış biçimler (küçük harf, boşluk, O/I/L).
const ilk = parola[0];
const yanlisHarf = ilk === "7" ? "8" : "7";
const tekHarfYanlis = yanlisHarf + parola.slice(1);
const elleYazim = parola.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l");

const vektor = {
  kaynak: "web/sira/yaghane/js/anahtar.js",
  sir_hex: Buffer.from(sir).toString("hex"),
  parola,
  kisa_ad: kisaAd,
  baska_kisa_ad: baskaKisaAd,
  iz: await A.iz(sir, kisaAd),
  iz_baska_kisa_ad: await A.iz(sir, baskaKisaAd),
  baska_sir_hex: Buffer.from(baskaSir).toString("hex"),
  iz_baska_sir: await A.iz(baskaSir, kisaAd),
  parola_baska_sir: A.parolaYaz(baskaSir),
  adlar: sifreliAdlar,
  baska_fabrika_metni: baskaFabrikaMetni,
  tek_harf_yanlis: tekHarfYanlis,
  tek_harf_yanlis_js: A.parolaOku(tekHarfYanlis) === null ? null : "okundu",
  elle_yazim: elleYazim,
  elle_yazim_js_hex: Buffer.from(A.parolaOku(elleYazim) || []).toString("hex"),
};
writeFileSync(cikti, JSON.stringify(vektor, null, 2) + "\n", "utf8");
console.log("vektör yazıldı: " + sifreliAdlar.length + " ad, iz " + vektor.iz);
