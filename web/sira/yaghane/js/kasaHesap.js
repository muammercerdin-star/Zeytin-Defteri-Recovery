// Kasa defteri, masraf ve gün sonu için saf fonksiyonlar (T4a). DOM, istek ve şifreleme YOK; para kuruş tamsayı.
// Tarayıcıda kasa.js / kasaEkran.js kullanır; Node'da tests/sira_web aynı fonksiyonları çalıştırır. Android (T4b)
// aynı hesabı tests/sira_web/kasa-ornek.json'daki sabit örnekle sınar.
//
// Şifreli içerik (sunucu göremez):
//   kasa_hareket: { yon: "G" | "C", kategori, tutar_kurus, sekil: "nakit" | "kart" | "havale", aciklama, sebep?,
//                   iptal_sebep? }
//   gun_kapanis:  { devir_kurus, nakit_giris_kurus, nakit_cikis_kurus, beklenen_kurus, sayilan_kurus, kart_kurus,
//                   havale_kurus, fark_kurus, not, acilis }

/** Hızlı masraf kategorileri (görseldeki sıra). */
export const MASRAF_KATEGORILERI = {
  mazot: "Mazot",
  elektrik: "Elektrik",
  su: "Su",
  bakim: "Bakım/arıza",
  yedek_parca: "Yedek parça",
  yevmiye: "Yevmiye",
  kira: "Kira",
  nakliye: "Nakliye",
  ambalaj: "Ambalaj alımı",
  diger: "Diğer",
};
/** Masraf dışı kategoriler: cari tahsilatı, tahsilat düzeltmesi ve diğer giriş. */
export const OZEL_KATEGORILER = { tahsilat: "Tahsilat", duzeltme: "Düzeltme", giris: "Diğer giriş" };
/** Kasadaki ödeme şekilleri (kısa adlar; cari.js'teki ODEME_SEKILLERI ile aynı anahtarlar). */
export const KASA_SEKILLERI = { nakit: "Nakit", kart: "Kart", havale: "Havale" };
/** Not ve açıklama üst sınırı (şifreli içerik 1000 baytı geçmesin). */
export const KASA_METIN_EN_COK = 160;

/** Cari satırından türeyen kasa satırının op_id'si: aynı cari kaydı yeniden denenince aynı kasa kaydı (tekrar yok). */
export function kasaOpu(cariOp) {
  return String(cariOp) + "-k";
}

/** Kapanış satırının AAD op_id'si. */
export function kapanisOpu(gun) {
  return "kapanis|" + gun;
}

function metin(deger) {
  return String(deger === undefined || deger === null ? "" : deger).replace(/\s+/g, " ").trim().slice(0, KASA_METIN_EN_COK);
}

function kurus(deger) {
  const n = Math.round(Number(deger));
  return Number.isFinite(n) ? n : 0;
}

/** Bu cari içeriği kasaya yazılan (nakit / kart / havale ile ödenen) bir tahsilat mı. Veresiye ve borç değil. */
export function kasaliTahsilatMi(nesne) {
  return Boolean(nesne && nesne.tur === "TAHSILAT" && KASA_SEKILLERI[nesne.sekil] && kurus(nesne.tutar_kurus) > 0);
}

/** Cari tahsilatının kasa satırı içeriği (yön G). kaynakYazi: "teslim" gibi kısa bir not. */
export function cariKasaNesnesi(cariNesne, kaynakYazi) {
  const ek = metin(kaynakYazi);
  return {
    yon: "G",
    kategori: "tahsilat",
    tutar_kurus: kurus(cariNesne.tutar_kurus),
    sekil: cariNesne.sekil,
    aciklama: "Cari tahsilat" + (ek ? " (" + ek + ")" : ""),
  };
}

/** Kasaya yazılmış bir tahsilatın ters kaydının karşı kasa satırı (yön C, kategori düzeltme). */
export function tersKasaNesnesi(hedefCari, sebep) {
  return {
    yon: "C",
    kategori: "duzeltme",
    tutar_kurus: kurus(hedefCari.tutar_kurus),
    sekil: hedefCari.sekil,
    aciklama: "Tahsilat düzeltmesi",
    sebep: metin(sebep),
  };
}
