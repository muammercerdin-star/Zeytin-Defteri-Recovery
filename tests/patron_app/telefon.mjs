// YD2 ortak telefon verisi: web'in GERÇEK kodu (telefonHesap.js maske/adres, anahtar.js şifre) sabit örnekleri
// işler; Java (UreticiTelefonTest) aynı sonucu bulmalı. IV'ler sayaçtır (rastgelelik yok).
// Kullanım: node telefon.mjs <anahtar.js> <telefonHesap.js> <çıktı.json>
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , anahtarYolu, telefonYolu, cikti] = process.argv;
if (!anahtarYolu || !telefonYolu || !cikti) {
  console.error("kullanım: node telefon.mjs <anahtar.js> <telefonHesap.js> <çıktı.json>");
  process.exit(2);
}
const A = await import(pathToFileURL(resolve(anahtarYolu)).href);
const TH = await import(pathToFileURL(resolve(telefonYolu)).href);

const SIR_HEX = "0102030405060708090a0b0c0d0e0f1011121314";
const KISA = "ortahan";
const sir = Uint8Array.from(Buffer.from(SIR_HEX, "hex"));
const anahtar = await A.veriAnahtari(sir, KISA);
let sayac = 0;
function iv() {
  sayac += 1;
  const b = new Uint8Array(12);
  new DataView(b.buffer).setUint32(8, 700 + sayac);
  return b;
}

const ORNEKLER = ["905321112245", "905419876592", "905351112218", "905000000000", "5321112245", "904321112245", "", "abc"];
const maskeler = ORNEKLER.map((tel) => ({ tel, maske: TH.telefonMaskele(tel), ara: TH.araAdresi(tel) }));

const ONAY = Date.parse("2026-12-11T09:00:00Z");
const kayitlar = [
  { id: 1, op: "op-yd2-java-01", nesne: { ad: "Mehmet Yılmaz", koy: "Girelli", not: "", tel: "905321112245", tel_onay: ONAY } },
  { id: 2, op: "op-yd2-java-02", nesne: { ad: "Hakan Kılınç", koy: "Yukarıköy", not: "" } },
  { id: 3, op: "op-yd2-java-03", nesne: { ad: "Onaysız Örnek", koy: "", not: "", tel: "905351112218" } },
  { id: 4, op: "op-yd2-java-04", nesne: { ad: "Bozuk Numara", koy: "", not: "", tel: "05321112245", tel_onay: ONAY } },
];
const ureticiler = [];
const beklenen = [];
for (const k of kayitlar) {
  const veri = await A.kayitSifrele(anahtar, KISA, "uretici", k.op, k.nesne, iv());
  ureticiler.push({ id: k.id, veri_sifreli: veri, olusturma: ONAY, op_id: k.op });
  const alan = TH.telAlanlari(k.nesne);
  beklenen.push({ id: k.id, tel: alan.tel || null, maske: TH.telefonMaskele(alan.tel) });
}
writeFileSync(cikti, JSON.stringify({ sir_hex: SIR_HEX, kisa_ad: KISA, maskeler, ham_uretici: { ureticiler }, beklenen }, null, 2));
