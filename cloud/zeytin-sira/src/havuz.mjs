// Yalnız kilitli havuz cihazına giden skaler alanlar. Alt nesneler ayrı seçilir.
function sec(kaynak, alanlar) {
  const sonuc = {};
  for (const alan of alanlar) {
    const deger = kaynak?.[alan];
    if (deger === null || ["boolean", "string", "number"].includes(typeof deger)) {
      sonuc[alan] = deger;
    }
  }
  return sonuc;
}

const SATIR = [
  "id", "gun", "sira_no", "konum", "kod", "token", "durum", "gelis", "baslama", "bitis",
  "tahmini", "durak_ms", "dokuldu_ms", "havuz_rev", "havuz_no", "goz_no", "asama", "goz_plan", "goz_dolum", "goz_bitis_ms",
  "kap", "kasa", "kg", "brut_kg", "ara_kg", "dara_kg", "plaka_sifreli", "yer_sifreli",
];

export function havuzGunu(g) {
  const v = sec(g, ["gun", "simdi", "saat", "veri_surum", "web_surum", "yenile_zaman"]);
  v.havuz_bicim = 1;
  v.yaghane = sec(g.yaghane, ["ad", "kisa_ad"]);
  v.cihaz = sec(g.cihaz, ["id", "rol", "anahtarli", "ortak"]);
  if (g.cihaz.nobet !== undefined) {
    v.cihaz.nobet = g.cihaz.nobet
      ? sec(g.cihaz.nobet, ["id", "personel_id", "ad_sifreli", "baslama", "bitis_plan", "yontem"])
      : null;
  }
  v.ayar = sec(g.ayar, ["anahtar_izi", "gun_baslangic", "kapasite_kg_saat", "duraklama"]);
  v.ayar.istasyon = sec(g.ayar.istasyon, ["goc", "acik", "havuz_sayisi", "goz_sayisi"]);
  v.ozet = sec(g.ozet, ["bekleyen", "bekleyen_kg", "biter", "kuyruk_sonu"]);
  const alanlar = v.cihaz.anahtarli ? [...SATIR, "ad_sifreli"] : SATIR;
  v.sira = g.sira.map(s => {
    const satir = sec(s, alanlar);
    if (s.teslim != null && s.dokuldu_ms != null) {
      satir.teslim_edildi = true;
    }
    return satir;
  });
  if (g.goz) {
    v.goz = sec(g.goz, ["akis", "yag", "adet", "hedef_kg", "en_cok_kg", "sure_dk"]);
    v.goz.atama = g.goz.atama.map(a => sec(a, ["goz_no", "sira_id", "dolum_ms", "bitis_ms", "yag_ms"]));
  }
  return v;
}

// İşlem kimliği tablosu diğer rollerle ortak. Kayıtlı gövde de aynı sınırdan geçer.
export function havuzSonucu(o, veri) {
  if (o.cihaz_rol !== "havuz") {
    return veri;
  }
  const v = sec(veri, [
    "id", "durum", "baslama", "bitis", "dokuldu_ms", "havuz_rev", "havuz_no", "goz_no", "dolu_goz_no", "islem", "tekrar", "hata", "mesaj",
  ]);
  if (veri.simdiki) {
    v.simdiki = sec(veri.simdiki, ["durum"]);
  }
  for (const alan of ["gozler", "dolu_gozler"]) {
    if (Array.isArray(veri[alan])) {
      v[alan] = veri[alan].filter(Number.isInteger);
    }
  }
  return v;
}
