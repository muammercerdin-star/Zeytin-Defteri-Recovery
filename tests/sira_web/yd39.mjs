// YD39 — "Kim ne yaptı" yeni satırları, rapor dönemleri ve eksik para günleri, Ayarlar'da yarım kalan yazı, Gösterge ücreti.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const J = join(dirname(fileURLToPath(import.meta.url)), "../../web/sira/yaghane/js");
const IZ = await import(join(J, "izHesap.js"));
const RH = await import(join(J, "raporHesap.js"));
const O = await import(join(J, "ortak.js"));
const H = await import(join(J, "v6Hesap.js"));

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

// 1) iz metinleri
const iz = (kod, ek) => IZ.izAyrintiMetni({ kod, ...ek }).replace(/\u00a0/g, " ");
for (const k of ["AYAR_DEGISTI", "KULLANICI_EKLENDI", "KULLANICI_SILINDI", "TESLIM_EDILDI", "DEPO_HAREKETI", "AMBALAJ_HAREKETI", "PIRINA_YAZILDI"]) {
  check(Boolean(IZ.OLAY_ADLARI[k]), "Türkçe ad: " + k);
}
esit(iz("AYAR_DEGISTI", { islem: "ucret", eski: 4, yeni: 4.5 }), "Sıkım ücreti: 4 → 4,5 TL/kg", "ücret");
esit(iz("AYAR_DEGISTI", { islem: "kasa_acik", eski: 0, yeni: 1 }), "Kasa ve cari: açıldı", "aç");
esit(iz("AYAR_DEGISTI", { islem: "kapasite", eski: 1500, yeni: 1000 }), "Kapasite: 1.500 → 1.000 kg/saat", "kapasite");
esit(iz("AYAR_DEGISTI", { islem: "hak_orani", eski: null, yeni: 8 }), "Hak yağı oranı: boş → %8", "oran");
esit(iz("AYAR_DEGISTI", { islem: "gun_baslangic", eski: 500, yeni: 630 }), "Gün başlangıcı: 05:00 → 06:30", "saat");
esit(iz("AYAR_DEGISTI", { islem: "yag_birimi", eski: 0, yeni: 1 }), "Yağ birimi: litre → kg", "birim");
check(/^16 lt teneke fiyatı: boş → 100/.test(iz("AYAR_DEGISTI", { islem: "teneke_fiyat", eski: null, yeni: 10000 })), "teneke fiyatı TL");
esit(iz("AYAR_DEGISTI", { islem: "havuz_sayisi", eski: 1, yeni: 2 }), "Havuz sayısı: 1 → 2", "sayı");
esit(iz("DEPO_HAREKETI", { islem: "duzeltme", yeni: -4.2 }), "−4,2 lt", "depo");
esit(iz("AMBALAJ_HAREKETI", { islem: "teneke", yeni: 200 }), "+200 16 lt teneke", "ambalaj");
esit(iz("PIRINA_YAZILDI", { eski: 4.5, yeni: 5 }), "4,5 → 5 ton", "pirina");
esit(iz("KULLANICI_SILINDI", { hedef_adi: "ali", yeni: 7 }), "ali", "kullanıcı");
check(iz("TAHSILAT_ALINDI", { musteri_adi: "Deneme Borçlu", tutar_yazi: "500 TL" }).includes("Deneme Borçlu · 500 TL"), "tahsilat: kimden, ne kadar");

// 2) dönemler
const ar = (d, ozel) => {
  const a = RH.donemAraligi("2026-12-24", d, ozel);
  return [a.bas, a.son, a.gunSayisi];
};
esit(ar("dun"), ["2026-12-23", "2026-12-23", 1], "dün");
esit(ar("buay"), ["2026-12-01", "2026-12-24", 24], "bu ay");
esit(ar("gecenay"), ["2026-11-01", "2026-11-30", 30], "geçen ay");
esit(RH.donemAraligi("2027-01-05", "gecenay").bas, "2026-12-01", "ocakta geçen ay aralıktır");
esit(ar("ozel", { bas: "2026-12-10", son: "2026-12-12" }), ["2026-12-10", "2026-12-12", 3], "seçilen günler");
esit(RH.DONEMLER.map((d) => d.etiket), ["Bugün", "Dün", "Son 7 gün", "Bu ay", "Geçen ay", "Son 30 gün", "Sezon", "Tarih seç"], "düğme yazıları");
esit(RH.ozelAralikHatasi("2026-12-10", "2026-12-12", "2026-12-24"), "", "geçerli aralık");
check(/sonra olamaz/.test(RH.ozelAralikHatasi("2026-12-13", "2026-12-12", "2026-12-24")), "ters aralık");
check(/Bugünden sonraki/.test(RH.ozelAralikHatasi("2026-12-13", "2026-12-25", "2026-12-24")), "ileri gün");
check(/En çok 400/.test(RH.ozelAralikHatasi("2025-01-01", "2026-12-24", "2026-12-24")), "uzun aralık");
check(/seç/.test(RH.ozelAralikHatasi("", "2026-12-24", "2026-12-24")), "boş gün");
const oz = RH.raporHesapla({
  donem: "ozel", bugun: "2026-12-24", bas: "2026-12-10", son: "2026-12-12", raporGunler: [], paraAcik: true,
  kasaSatirlari: [{ gun: "2026-12-11", cozulemedi: true }, { gun: "2026-12-20", cozulemedi: true }],
  cariSatirlari: [{ gun: "2026-12-10", cozulemedi: true }, { gun: "2026-12-11", cozulemedi: true }],
});
esit([oz.para.kasaCozulemeyen, oz.para.cariCozulemeyen, oz.para.cozulemeyenGunler], [1, 2, ["2026-12-10", "2026-12-11"]], "açılamayan kayıtların günleri");

// 3) yarım kalan ayar yazısı
const e = { value: "", dataset: {} };
O.ayarDoldur(e, 1500);
esit([e.value, O.ayarKirliMi(e)], ["1500", false], "yüklenen değer temiz");
e.value = "1000";
O.ayarDoldur(e, 1500);
esit([e.value, O.ayarKirliMi(e)], ["1000", true], "kaydedilmemiş yazı ezilmez");
O.ayarTemizle({ querySelectorAll: () => [e] });
O.ayarDoldur(e, 1200);
esit(e.value, "1200", "kaydedilince yeniden sunucudaki değer gelir");
O.ayarDoldur(e, null);
esit(e.value, "", "boş ayar");

// 4) Gösterge
const T = Date.parse("2026-12-24T09:00:00+03:00");
const veri = {
  gun: "2026-12-24", saat: T, ayar: { ucret_kg: 4, gun_baslangic: "05:00", kasa_acik: true }, ozet: { islenen: 1, islenen_kg: 400 },
  sira: [
    { id: 1, sira_no: 1, gun: "2026-12-24", durum: "bitti", kg: 400, bitis: T - 3600e3, teslim: null, yag_kg: 80 },
    { id: 2, sira_no: 9, gun: "2026-12-23", durum: "bitti", kg: 650, bitis: T - 24 * 3600e3, teslim: T, yag_kg: 100 },
  ],
};
const cari = [{ id: 5, sira_id: 2, uretici_id: 1, zaman: T, silindi: 0, yon: "B", tur: "SIKIM", tutar_kurus: 260000 }];
const kz = H.bugunKazancOzeti({ veri, cariHareketler: cari });
const sikim = kz.kalemler.find((x) => x.id === "sikim");
esit([kz.bugun.sikimUcretiKurus, kz.bugun.oncekiGunIsiKurus], [160000, 260000], "bugün işlenen ayrı, dün biten bugün teslim ayrı");
check(/önceki günlerden bugün teslim edilen/.test(sikim.not), "ayrı tutar notta: " + sikim.not);
esit([H.henuzOdenmeyen(veri, null, "kapali").tl, H.henuzOdenmeyen(veri, null, "kapali").alt], [null, "fabrika anahtarı gerekli"], "anahtarsız tarayıcıda fazla tutar yazılmaz");
esit(H.henuzOdenmeyen(veri, cari).tl, 1600, "anahtarlıyken aynı hesap");

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD39 (web)");
process.exit(bad ? 1 : 0);
