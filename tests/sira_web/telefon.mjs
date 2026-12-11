// YD2 web testleri: üretici kartında telefon (Karar A1). Saf hesaplar (telefonHesap.js), PUT gövdesi
// (ureticiTelefon.js telefonGovdesi, gerçek anahtar.js), kasa.js'in gerçek plaka güncellemesi (sahte fetch) ve kaynak
// taramaları. Sabit sır, sabit IV ve sabit zamanlar: rastgele veri yok, her çalıştırmada aynı sonuç; sayfadaki başka
// kayıtlara bağlı değil.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");

const A = await import(join(js, "anahtar.js"));
const TH = await import(join(js, "telefonHesap.js"));
const UT = await import(join(js, "ureticiTelefon.js"));
const C = await import(join(js, "cari.js"));
const KA = await import(join(js, "kasa.js"));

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
  const x = JSON.stringify(a);
  const y = JSON.stringify(b);
  check(x === y, m + " (beklenen " + y + ", gelen " + x + ")");
}

const T = Date.parse("2026-12-11T09:00:00Z");
const GUN = 86400000;
const sir = Uint8Array.from({ length: 20 }, (_, i) => i + 1);
const KISA = "ortahan";
const anahtar = await A.veriAnahtari(sir, KISA);
let ivSayaci = 0;
function iv() {
  ivSayaci++;
  return Uint8Array.from({ length: 12 }, (_, i) => (ivSayaci * 17 + i) & 255);
}
// Düz telefon desenleri: 05xxxxxxxxx, 5xxxxxxxxx, 90/+90 ve boşluklu biçimler.
const TEL_DESENI = /(\+?90[\s-]?)?0?\s?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/;

// ---------------------------------------------------------------- maskeleme ve adresler
{
  esit(TH.telefonMaskele("905321112245"), "0532 *** ** 45", "maske 0532 *** ** 45");
  esit(TH.telefonMaskele("905419876592"), "0541 *** ** 92", "maske 0541 *** ** 92");
  esit(TH.telefonMaskele("5321112245"), "", "saklanan biçim dışı → boş");
  esit(TH.telefonMaskele(null), "", "null → boş");
  esit(TH.telefonMaskele("904321112245"), "", "5 ile başlamayan → boş");
  esit(TH.araAdresi("905321112245"), "tel:+905321112245", "Ara adresi tel:+90…");
  esit(TH.smsAdresi("905321112245"), "sms:+905321112245", "SMS adresi sms:+90…");
  esit(TH.araAdresi("abc"), null, "geçersiz numarada Ara adresi yok");
}

// ---------------------------------------------------------------- telKaydi / telSil / telAlanlari
{
  const temel = { ad: "Mehmet Yılmaz", koy: "Girelli", not: "kasa getirir", araclar: [{ plaka: "45 ABC 123", son_dara_kg: 1450, son_zaman: T - GUN }] };
  const onaysiz = TH.telKaydi(temel, "0532 111 22 45", false, T);
  check(Boolean(onaysiz.hata) && onaysiz.nesne === undefined, "onay kutusu işaretsiz → hata, nesne yok");
  check(TH.telKaydi(temel, "0532 111 22 45", "evet", T).hata, "onay yalnız true kabul edilir");
  for (const bicim of ["0532 111 22 45", "+90 532 111 22 45", "5321112245", "905321112245", "0 (532) 111-22-45"]) {
    const r = TH.telKaydi(temel, bicim, true, T);
    esit(r.nesne && r.nesne.tel, "905321112245", "biçim " + bicim + " → 905321112245");
  }
  const r = TH.telKaydi(temel, "0532 111 22 45", true, T);
  esit(r.nesne.tel_onay, T, "tel_onay = onay zamanı");
  esit({ ...r.nesne, tel: undefined, tel_onay: undefined }, { ...temel, tel: undefined, tel_onay: undefined }, "telKaydi diğer alanlara dokunmaz");
  check(TH.telKaydi(temel, "0212 111 22 45", true, T).hata, "sabit hat (5 ile başlamayan) reddedilir");
  check(TH.telKaydi(temel, "", true, T).hata, "boş numara reddedilir");
  const silinmis = TH.telSil(r.nesne);
  check(!("tel" in silinmis) && !("tel_onay" in silinmis), "telSil tel ve tel_onay'ı çıkarır");
  esit(silinmis, temel, "telSil diğer alanları aynen bırakır");
  esit(TH.telAlanlari(r.nesne), { tel: "905321112245", tel_onay: T }, "telAlanlari geçerli kayıt");
  esit(TH.telAlanlari({ tel: "905321112245" }), {}, "onaysız numara yok sayılır");
  esit(TH.telAlanlari({ ad: "x" }), {}, "telefonsuz kayıtta alan yok");
}

// ---------------------------------------------------------------- telefonuKoru (not ve plaka yazımı)
{
  const eski = { ad: "Mehmet Yılmaz", koy: "Girelli", not: "eski not", araclar: [], tel: "905321112245", tel_onay: T - 5 * GUN };
  const notKaydi = C.ureticiKaydi(eski.ad, eski.koy, "yeni not", eski.araclar);
  check(!("tel" in notKaydi.nesne), "ureticiKaydi telefonu kurmaz (bu yüzden korunmalı)");
  TH.telefonuKoru(notKaydi, eski);
  esit([notKaydi.nesne.tel, notKaydi.nesne.tel_onay], [eski.tel, eski.tel_onay], "not kaydından sonra tel ve tel_onay aynen");
  esit(notKaydi.nesne.not, "yeni not", "not değişti");
  const telsiz = { ad: "Hakan Kılınç", koy: "Yukarıköy", not: "", araclar: [] };
  const telsizKayit = C.ureticiKaydi(telsiz.ad, telsiz.koy, "not", telsiz.araclar);
  TH.telefonuKoru(telsizKayit, telsiz);
  check(!("tel" in telsizKayit.nesne) && !("tel_onay" in telsizKayit.nesne), "telefonsuz kayıtta tel/tel_onay hiç oluşmaz");
  const onaysizEski = { ...telsiz, tel: "905321112245" };
  const k2 = C.ureticiKaydi(telsiz.ad, telsiz.koy, "", []);
  TH.telefonuKoru(k2, onaysizEski);
  check(!("tel" in k2.nesne), "onaysız eski numara taşınmaz");
  esit(TH.telefonuKoru(undefined, eski), undefined, "kayıt yoksa dokunmaz");
  esit(TH.telefonuKoru({ hata: "x" }, eski), { hata: "x" }, "hatalı kayıtta (nesne yok) dokunmaz");
  // 980 bayt sınırı: telefonsuz sığan ama telefonla sığmayan kayıt (sabit arama; rastgele değil). ureticiKaydi notu
  // 400 karakterde keser, bu yüzden araç sayısı da aranır; kayıt ureticiKaydi'den hiç kısaltılmadan çıkmalı.
  const boyutu = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
  const aracListesi = (adet) => Array.from({ length: adet }, (_, i) => ({ plaka: "45 ABC 10" + i, son_dara_kg: 1400 + i, son_zaman: T - i * GUN }));
  let sinirNot = null;
  let sinirArac = [];
  for (let adet = 0; adet <= 6 && sinirNot === null; adet++) {
    for (let uzunluk = 0; uzunluk <= 400 && sinirNot === null; uzunluk++) {
      const aday = C.ureticiKaydi("Mustafa Karaca", "Kavaklıdere", "ç".repeat(uzunluk), aracListesi(adet));
      const tam = aday.nesne.not.length === uzunluk && (aday.nesne.araclar || []).length === adet;
      if (tam && boyutu(aday.nesne) <= 980 && boyutu({ ...aday.nesne, tel: eski.tel, tel_onay: eski.tel_onay }) > 980) {
        sinirNot = "ç".repeat(uzunluk);
        sinirArac = aracListesi(adet);
      }
    }
  }
  check(sinirNot !== null, "sınırda not bulundu (telefonsuz sığar, telefonla sığmaz)");
  const sinir = C.ureticiKaydi("Mustafa Karaca", "Kavaklıdere", sinirNot, sinirArac);
  const sinirOnce = JSON.stringify(sinir.nesne);
  TH.telefonuKoru(sinir, eski);
  esit(sinir.hata, "Not çok uzun; telefonla birlikte sığmıyor. Notu kısaltın ya da telefonu silin.", "sınırda not + telefon: uyarı");
  esit(sinir.hata, TH.SIGMIYOR_UYARISI, "uyarı sabiti aynı metin");
  esit(JSON.stringify(sinir.nesne), sinirOnce, "sınırda: not kısaltılmadı, nesneye telefon eklenmedi");
  esit(sinir.nesne.not, sinirNot, "sınırda: not aynen (sessiz kısaltma yok)");
  const telsizUzun = C.ureticiKaydi("Mustafa Karaca", "Kavaklıdere", sinirNot, sinirArac);
  TH.telefonuKoru(telsizUzun, { ad: "Mustafa Karaca" });
  check(!telsizUzun.hata && telsizUzun.nesne.not === sinirNot && !("tel" in telsizUzun.nesne), "telefonsuz kayıtta aynı not bugünkü gibi kaydedilir");
  const yeniTel = TH.telKaydi(sinir.nesne, "0532 111 22 45", true, T);
  esit([yeniTel.hata, yeniTel.nesne], [TH.SIGMIYOR_UYARISI, undefined], "kartta yeni numara da sınırı aşarsa kaydedilmez");
  const sigan = C.ureticiKaydi("Mustafa Karaca", "Kavaklıdere", "kısa not", []);
  TH.telefonuKoru(sigan, eski);
  const sifreli = await A.kayitSifrele(anahtar, KISA, "uretici", "op-yd2-sinir", sigan.nesne, iv());
  check(!sigan.hata && sigan.nesne.tel === eski.tel && sifreli.length <= 1400, "sığan kayıtta telefon taşınır, şifreli metin sunucu sınırında");
}

// ---------------------------------------------------------------- PUT gövdesi: onaysızken telefon yok
{
  const op = "op-yd2-uretici-01";
  const duz = { ad: "Mehmet Yılmaz", koy: "Girelli", not: "" };
  const ham = { id: 7, op_id: op, veri_sifreli: await A.kayitSifrele(anahtar, KISA, "uretici", op, duz, iv()) };
  const onaysiz = await UT.telefonGovdesi(anahtar, KISA, ham, (x) => TH.telKaydi(x, "0532 111 22 45", false, T), iv());
  check(Boolean(onaysiz.hata) && !onaysiz.govde, "onaysız: gövde kurulmaz (istek gönderilmez)");
  const onayli = await UT.telefonGovdesi(anahtar, KISA, ham, (x) => TH.telKaydi(x, "0532 111 22 45", true, T), iv());
  check(Boolean(onayli.govde), "onaylı: gövde kuruldu");
  const metin = JSON.stringify(onayli.govde);
  check(!TEL_DESENI.test(metin) && !metin.includes("5321112245") && !metin.includes("tel_onay"), "PUT gövdesinde düz numara ve onay alanı yok");
  esit(Object.keys(onayli.govde), ["veri_sifreli"], "PUT gövdesi yalnız veri_sifreli");
  const cozulen = await A.kayitCoz(anahtar, KISA, "uretici", op, onayli.govde.veri_sifreli);
  esit(cozulen, { ...duz, tel: "905321112245", tel_onay: T }, "aynı op_id ile çözülür (B1); tel ve tel_onay şifreli nesnede");
  check((await A.kayitCoz(anahtar, KISA, "uretici", "op-baska", onayli.govde.veri_sifreli)) === null, "başka op_id ile çözülmez");
  const ham2 = { ...ham, veri_sifreli: onayli.govde.veri_sifreli };
  const sil = await UT.telefonGovdesi(anahtar, KISA, ham2, (x) => ({ nesne: TH.telSil(x) }), iv());
  const silinen = await A.kayitCoz(anahtar, KISA, "uretici", op, sil.govde.veri_sifreli);
  esit(silinen, duz, "Telefonu sil: tel/tel_onay çıktı, diğer alanlar aynı");
  check(sil.govde.veri_sifreli !== onayli.govde.veri_sifreli, "silmede yeni IV (şifreli metin değişti)");
  const bozuk = await UT.telefonGovdesi(anahtar, KISA, { ...ham, op_id: "op-yanlis" }, (x) => ({ nesne: x }), iv());
  check(Boolean(bozuk.hata), "çözülemeyen kayıtta gövde yok");
}

// ---------------------------------------------------------------- kasa.js gerçek plaka güncellemesi (sahte fetch)
{
  const op = "op-yd2-plaka-01";
  const telli = { ad: "Mehmet Yılmaz", koy: "Girelli", not: "not", tel: "905321112245", tel_onay: T - GUN };
  const opT = "op-yd2-plaka-02";
  const telsiz = { ad: "Hakan Kılınç", koy: "Yukarıköy", not: "" };
  const satirlar = [
    { id: 1, op_id: op, olusturma: T - 30 * GUN, veri_sifreli: await A.kayitSifrele(anahtar, KISA, "uretici", op, telli, iv()) },
    { id: 2, op_id: opT, olusturma: T - 30 * GUN, veri_sifreli: await A.kayitSifrele(anahtar, KISA, "uretici", opT, telsiz, iv()) },
  ];
  const putlar = [];
  const istekler = [];
  const oncekiFetch = globalThis.fetch;
  globalThis.fetch = async (yol, init) => {
    istekler.push(String(yol) + " " + ((init && init.body) || ""));
    if (init && init.method === "PUT") {
      const id = Number(String(yol).split("/").pop());
      const govde = JSON.parse(init.body);
      putlar.push({ id, govde });
      const s = satirlar.find((x) => x.id === id);
      s.veri_sifreli = govde.veri_sifreli;
      return new Response(JSON.stringify({ uretici: s }), { status: 200 });
    }
    return new Response(JSON.stringify({ ureticiler: satirlar }), { status: 200 });
  };
  KA.kasaYardimi({ anahtarlar: () => ({ veri: anahtar }) });
  KA.kasaVerisi({ yaghane: { kisa_ad: KISA }, ayar: { kasa_acik: false, kantar_acik: true } }, "tamam");
  const r1 = await KA.ureticiPlakaGuncelle(1, "45 ABC 123", 1450, T);
  const r2 = await KA.ureticiPlakaGuncelle(2, "45 ABC 234", 150, T);
  globalThis.fetch = oncekiFetch;
  check(r1.ok && r2.ok, "plaka güncellemesi iki üreticide de yazıldı");
  const n1 = await A.kayitCoz(anahtar, KISA, "uretici", op, putlar.find((p) => p.id === 1).govde.veri_sifreli);
  esit([n1.tel, n1.tel_onay], [telli.tel, telli.tel_onay], "plaka kaydından sonra tel ve tel_onay aynen");
  esit(n1.araclar.map((a) => a.plaka), ["45 ABC 123"], "plaka yazıldı");
  esit([n1.ad, n1.koy, n1.not], [telli.ad, telli.koy, telli.not], "ad, köy, not aynı");
  const n2 = await A.kayitCoz(anahtar, KISA, "uretici", opT, putlar.find((p) => p.id === 2).govde.veri_sifreli);
  check(!("tel" in n2) && !("tel_onay" in n2), "telefonsuz kayıtta plaka yazımı tel/tel_onay oluşturmaz");
  const hepsi = istekler.join("\n");
  check(!TEL_DESENI.test(hepsi) && !hepsi.includes("5321112245"), "plaka akışındaki hiçbir istekte düz numara yok");
  const liste = KA.ureticiListesiAl();
  esit(liste.find((u) => u.id === 1).tel, "905321112245", "kasa.js ureticiCoz tel'i belleğe taşır");
  check(!("tel" in liste.find((u) => u.id === 2)), "telefonsuz üreticide tel alanı yok");
  // Plaka yazımı sınırda: kayıt yok, uyarı var, not ve telefon değişmemiş. Kayıtta 5 araç var; aynı plakanın darası
  // güncellenir (araç sayısı değişmez). Not, telefonsuz sığıp telefonla sığmayacak biçimde sabit aramayla seçilir.
  const besArac = Array.from({ length: 5 }, (_, i) => ({ plaka: "45 KLM 89" + i, son_dara_kg: 1600 + i, son_zaman: T - (i + 1) * GUN }));
  let sinirNotu = null;
  for (let uzunluk = 0; uzunluk <= 400 && sinirNotu === null; uzunluk++) {
    const yeniAraclar = C.aracHafizaGuncelle(besArac, "45 KLM 890", 1620, T);
    const aday = C.ureticiKaydi("Sınır Üretici", "Köy", "ç".repeat(uzunluk), yeniAraclar);
    const boy = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
    const tam = aday.nesne.not.length === uzunluk && (aday.nesne.araclar || []).length === yeniAraclar.length;
    if (tam && boy(aday.nesne) <= 980 && boy({ ...aday.nesne, tel: "905351112218", tel_onay: T - GUN }) > 980) {
      sinirNotu = "ç".repeat(uzunluk);
    }
  }
  check(sinirNotu !== null, "plaka sınır notu bulundu");
  const opS = "op-yd2-plaka-03";
  const sinirli = { ad: "Sınır Üretici", koy: "Köy", not: sinirNotu, araclar: besArac, tel: "905351112218", tel_onay: T - GUN };
  satirlar.push({ id: 3, op_id: opS, olusturma: T - 30 * GUN, veri_sifreli: await A.kayitSifrele(anahtar, KISA, "uretici", opS, sinirli, iv()) });
  const sakli = satirlar[2].veri_sifreli;
  const putOnce = putlar.length;
  globalThis.fetch = async (yol, init) => {
    if (init && init.method === "PUT") {
      putlar.push({ id: 3, govde: JSON.parse(init.body) });
      return new Response("{}", { status: 200 });
    }
    return new Response(JSON.stringify({ ureticiler: satirlar }), { status: 200 });
  };
  const r3 = await KA.ureticiPlakaGuncelle(3, "45 KLM 890", 1620, T);
  globalThis.fetch = oncekiFetch;
  esit(r3.hata, TH.SIGMIYOR_UYARISI, "plaka sınırda: uyarı döner (kantar ekranı gösterir)");
  esit(putlar.length, putOnce, "plaka sınırda: PUT yok (kayıt yapılmadı)");
  const n3 = await A.kayitCoz(anahtar, KISA, "uretici", opS, satirlar[2].veri_sifreli);
  check(satirlar[2].veri_sifreli === sakli && n3.not === sinirNotu && n3.tel === "905351112218", "plaka sınırda: not ve telefon değişmedi");
}

// ---------------------------------------------------------------- istemci araması (cari.js ureticiAra)
{
  const u = [
    { id: 1, ad: "Mehmet Yılmaz", koy: "Girelli", tel: "905321112245", tel_onay: T },
    { id: 2, ad: "Hakan Kılınç", koy: "Yukarıköy", tel: "905419876592", tel_onay: T },
    { id: 3, ad: "Mustafa Karaca", koy: "Kavaklıdere" },
  ];
  TH.telAramasiAyarla(false);
  esit(C.ureticiAra(u, "0532").map((x) => x.id), [], "özellik kapalı: telefonla arama yok (bugünkü gibi)");
  esit(C.ureticiAra(u, "Hakan").map((x) => x.id), [2], "özellik kapalı: ad araması aynı");
  TH.telAramasiAyarla(true);
  esit(C.ureticiAra(u, "0532 111").map((x) => x.id), [1], "0532 111 → Mehmet");
  esit(C.ureticiAra(u, "+90 541 987 65 92").map((x) => x.id), [2], "+90 541 987 65 92 → Hakan");
  esit(C.ureticiAra(u, "5419876592").map((x) => x.id), [2], "10 hane → Hakan");
  esit(C.ureticiAra(u, "2245").map((x) => x.id), [1], "son 4 hane → Mehmet");
  esit(C.ureticiAra(u, "45").map((x) => x.id), [], "2 hane telefon araması sayılmaz");
  esit(C.ureticiAra(u, "Kavak").map((x) => x.id), [3], "köy araması aynı");
  esit(C.ureticiAra(u, "").map((x) => x.id), [1, 2, 3], "boş arama hepsi");
  esit(TH.telAramaAnahtari("Yukarı 5"), null, "harf içeren arama telefon araması değil");
  TH.telAramasiAyarla(false);
}

// ---------------------------------------------------------------- pasif üreticiler
{
  const u = [
    { id: 1, olusturma: T - 400 * GUN, tel: "905321112245", tel_onay: T, araclar: [] },
    { id: 2, olusturma: T - 400 * GUN, tel: "905419876592", tel_onay: T, araclar: [{ plaka: "45 A 1", son_zaman: T - 10 * GUN }] },
    { id: 3, olusturma: T - 400 * GUN, tel: "905351112218", tel_onay: T, araclar: [] },
    { id: 4, olusturma: T - 400 * GUN, araclar: [] },
    { id: 5, olusturma: T - 5 * GUN, tel: "905361112222", tel_onay: T, araclar: [] },
  ];
  const h = [
    { uretici_id: 3, zaman: T - 20 * GUN, silindi: 0 },
    { uretici_id: 1, zaman: T - 20 * GUN, silindi: 1 },
  ];
  esit(TH.pasifUreticiler(u, h, 180, T).map((x) => x.id), [1], "180 gün: yalnız işlemsiz ve telefonlu (silinmiş hareket sayılmaz)");
  esit(TH.pasifUreticiler(u, h, 7, T).map((x) => x.id), [1, 2, 3], "7 gün: araç ve cari zamanları da işlemdir");
  esit(TH.PASIF_GUNLERI, [90, 180, 365], "seçenekler 90/180/365");
  esit(TH.PASIF_VARSAYILAN, 180, "varsayılan 180 gün");
}

// ---------------------------------------------------------------- özellik kapalıyken (D1) ve kaynak taramaları
{
  check(UT.telefonOzelligiAcik() === false, "varsayılan kapalı (ayar yok)");
  esit(UT.telefonMaskesi({ id: 1, tel: "905321112245", tel_onay: T }), [], "kapalıyken listede maske yok");
  const ut = readFileSync(join(js, "ureticiTelefon.js"), "utf8");
  const th = readFileSync(join(js, "telefonHesap.js"), "utf8");
  const kj = readFileSync(join(js, "kasa.js"), "utf8");
  const cj = readFileSync(join(js, "cari.js"), "utf8");
  check(!/document|window|localStorage|fetch\(/.test(th), "telefonHesap.js saf");
  check(!/innerHTML|insertAdjacentHTML|style=|\.style\b|console\./.test(ut + th), "CSP: satır içi stil/HTML ve log yok");
  check(/if \(!acik && !kayitli\)|\(!acik && !kayitli\)/.test(ut), "kapalı ve numarasızken kart bölümü eklenmez");
  check(/if \(acik\) \{\n    kart\.append\(kayitFormu/.test(ut), "telefon alanı ve onay kutusu yalnız özellik açıkken");
  check(/if \(!onayKutu\.checked\) \{[\s\S]*?return;\n    \}[\s\S]*?telefonlariYaz/.test(ut), "onay işaretsizken istek gönderilmeden çıkılır");
  check(/api\("\/api\/yaghane\/uretici"\)/.test(ut) && /api\("\/api\/yaghane\/uretici\/" \+ ham\.id, "PUT", g\.govde\)/.test(ut), "yalnız üretici listesi ve PUT /uretici/:id (adreste numara yok)");
  check(!/textContent = [^;]*\.tel\b/.test(ut) && !/el\([^()]*,\s*(u|x)\.tel\)/.test(ut) && (ut.match(/u\.tel\b/g) || []).length === (ut.match(/(telefonMaskele|araAdresi|smsAdresi)\(u\.tel\)/g) || []).length, "tam numara ekrana yazılmaz (yalnız maske)");
  const koru = kj.match(/const kayit = ureticiKaydi\(u\.ad, u\.koy, [^\n]+\n    telefonuKoru\(kayit, u\);\n    if \(kayit\.hata\) \{/g) || [];
  esit(koru.length, 2, "kasa.js: not ve plaka yazımında telefonuKoru satırı (2 yer)");
  check(kj.includes("    ...telAlanlari(n),\n"), "kasa.js ureticiCoz telefon alanlarını taşır");
  check(cj.includes("const telBulunan = telefonAramasi(ureticiler, aranan);"), "cari.js ureticiAra telefon aramasını önce dener");
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  check(sw.includes('"/yaghane/js/telefonHesap.js"') && sw.includes('"/yaghane/js/ureticiTelefon.js"'), "sw.js yeni dosyaları önbelleğe alır");
  check(sw.includes('const SURUM = "zs-34";'), "sw.js SURUM zs-34 (YD2)");
  const css = readFileSync(join(yag, "panel.css"), "utf8");
  const ydCss = css.slice(css.indexOf("/* YD2"));
  const kurallar = ydCss.split("\n").filter((x) => x.includes("{"));
  check(kurallar.length >= 5 && kurallar.every((x) => x.startsWith("html.yeni-panel ")), "YD2 CSS yalnız html.yeni-panel altında");
  const havuzcu = readFileSync(join(js, "havuzcu.js"), "utf8");
  check(!havuzcu.includes("ureticiTelefon") && !havuzcu.includes("telefonHesap"), "havuzcu ekranı değişmedi");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD2 üretici telefonu (web)");
process.exit(bad ? 1 : 0);
