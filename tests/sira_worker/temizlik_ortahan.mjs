// Ortahan deneme verisi temizliği (cloud/zeytin-sira/goc-temizle-ortahan-deneme.sql) otomatik yerel testleri.
// Tüm göçler uygulandıktan sonra PRAGMA foreign_keys = ON ile 4 senaryo sınanır:
//   1) Normal çalışma (tam 1 eşleşme): 25 tablo 0 (İE-1: arac, personel, personel_kart; YD17.1: kasa_acilis dahil), kurulum/tanım
//      tabloları + 2. fabrika + global tablolar birebir korunur; 7B (yalnız Ortahan'da yaghane.duraklama = NULL ve kullanici.olay_son_okunan = 0) doğrulanır.
//   2) Canlı D1 uyumu: canlıda olmayan bildirim_abone ve fcm_abone tabloları yokken de hatasız çalışır.
//   3) 0 eşleşme: CHECK bekçisiyle durur, hiçbir tablodan tek satır silinmez/değişmez.
//   4) 2 eşleşme: CHECK bekçisiyle durur, hiçbir tablodan tek satır silinmez/değişmez.
//   5) YD17.1: kasa_acilis (goc-kasa-acilis.sql) yokken sayım sorgusunda durur, tek satır silinmez.
// YD17.1: kasa_acilis silinir; ambalaj_hareket'in BIDON_YESIL (goc-stok-2.sql) satırları da silinir.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1, yorumsuz } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const temizlikSql = readFileSync(join(dir, "goc-temizle-ortahan-deneme.sql"), "utf8");

const GOCLER = [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
  "goc-kabul.sql",
  "goc-arac.sql",
  "goc-iz.sql",
  "goc-dolum.sql",
  "goc-dolum-2.sql",
  // YD17.1: kasa_acilis tablosu ve ambalaj_hareket.tur içinde BIDON_YESIL.
  "goc-kasa-acilis.sql",
  "goc-stok-2.sql",
];

const SILINECEK_TABLOLAR = [
  "sira_dolum",
  "kabul_tartim",
  "kabul_meta",
  "sms_kuyruk",
  "olay",
  "kasa_hareket",
  "gun_kapanis",
  // YD17.1: gün içi şifreli açılış devri (dünden kalan para).
  "kasa_acilis",
  "cari_hareket",
  "stok_hareket",
  "ambalaj_hareket",
  "pirina",
  "bakim_kayit",
  "nobet",
  "kod_yedegi",
  "islem_kaydi",
  "isabet",
  "gun_ozet",
  "hata_kaydi",
  "sira",
  "kabul",
  "uretici",
  // İE-1: eski fabrika anahtarıyla şifreli satırlar (yeni anahtarla okunamaz); personel_kart personel'den önce.
  "personel_kart",
  "personel",
  "arac",
];

const KALACAK_YAGHANE_TABLOLARI = [
  "kullanici",
  "cihaz",
  "davet",
  "makine",
  "tank",
  "ekran_surum",
];

const GLOBAL_TABLOLAR = ["destek_konsol", "giris_deneme", "sayac"];

const T = Date.parse("2026-12-15T09:00:00Z");
let n = 0;
let bad = 0;

function check(ok, msg) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + msg);
  }
}

function esit(a, b, msg) {
  const ja = JSON.stringify(a);
  const jb = JSON.stringify(b);
  check(ja === jb, msg + ": " + ja + " beklenen " + jb);
}

function yeniDb() {
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  return db;
}

function ifadeler(sql) {
  return yorumsuz(sql)
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function temizligiCalistirVeLogla(db) {
  const gunluk = [];
  for (const stmt of ifadeler(temizlikSql)) {
    if (/^SELECT\b/i.test(stmt)) {
      const r = await db.prepare(stmt).all();
      gunluk.push(r.results);
    } else {
      await db.prepare(stmt).run();
    }
  }
  return gunluk;
}

async function fabrikaKurVeDoldur(db, { id, ad, kisaAd, onEk, duraklama, okunan1, okunan2 }) {
  const anahtarIzi = "iz-" + onEk + "-1234567890";
  const sifreli = "1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const maske = "1.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
  const kod4 = String(1000 + id * 111).slice(0, 4);
  const kod4b = String(2000 + id * 111).slice(0, 4);
  const token22 = (onEk + "0000000000000000000000").slice(0, 22);
  const ozet43 = (onEk + "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").slice(0, 43);
  const kartOzet43 = (onEk + "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb").slice(0, 43);
  const gun = "2026-12-14";

  await db
    .prepare(
      "INSERT INTO yaghane (" +
        "id, ad, kisa_ad, kapasite_kg_saat, gun_baslangic, anahtar_izi, olusturma, duraklama, " +
        "yag_birimi, hak_orani, ucret_kg, hat_esik_dk, kantar_acik, kasa_acik, teneke16_kurus, bidon5_kurus, " +
        "bakim_acik, sms_acik, sms_esik_kisi, sms_saglayici, sms_gunluk_limit, sms_durdu_zaman, " +
        "istasyon_acik, havuz_sayisi, goz_sayisi, fis_turu, sms_kayit_acik, sms_isleme_acik, " +
        "yonetim_patron, teneke16_esik, bidon5_esik, yenile_zaman, destek_izni, kurtarma_karti_zaman, " +
        "kabul_acik, box_dara_kg, yesil_bidon_lt, skt_ay, bidon_yesil_kurus" +
        ") VALUES (" +
        "?, ?, ?, 1800, '05:30', ?, ?, ?, " +
        "'litre', 8.5, 6.25, 45, 1, 1, 11000, 4500, " +
        "1, 1, 3, 'netgsm', 250, NULL, " +
        "1, 3, 6, 'etiket58', 1, 1, " +
        "1, 25, 30, NULL, 0, ?, " +
        "1, 18.5, 55, 12, 25000)"
    )
    .bind(id, ad, kisaAd, anahtarIzi, T - 86400000, duraklama, T - 7200000)
    .run();

  const k1 = id * 100 + 1;
  const k2 = id * 100 + 2;
  await db
    .prepare(
      "INSERT INTO kullanici (id, yaghane_id, kullanici_adi, sifre_ozeti, rol, patron, olay_son_okunan) " +
        "VALUES (?, ?, ?, 'pbkdf2$10000$aa$bb', 'ofis', 1, ?)"
    )
    .bind(k1, id, onEk + "_patron", okunan1)
    .run();
  await db
    .prepare(
      "INSERT INTO kullanici (id, yaghane_id, kullanici_adi, sifre_ozeti, rol, patron, olay_son_okunan) " +
        "VALUES (?, ?, ?, 'pbkdf2$10000$cc$dd', 'havuzcu', 0, ?)"
    )
    .bind(k2, id, onEk + "_havuz", okunan2)
    .run();

  const cihazId = id * 100 + 10;
  const davetId = id * 100 + 11;
  await db
    .prepare(
      "INSERT INTO cihaz (id, yaghane_id, ad, rol, anahtarli, kalici_depolama, olusturma, son_gorulme, son_surum, iptal_zaman, ekleyen_kullanici_id, ortak) " +
        "VALUES (?, ?, ?, 'dolum', 1, 1, ?, ?, 'zs-50', NULL, ?, 1)"
    )
    .bind(cihazId, id, onEk + " Dolum 1", T - 50000, T - 1000, k1)
    .run();

  await db
    .prepare(
      "INSERT INTO davet (id, ozet, yaghane_id, rol, ad, olusturma, bitis, durum, ekleyen_kullanici_id, cihaz_id, tamam_zaman) " +
        "VALUES (?, ?, ?, 'dolum', ?, ?, ?, 'tamamlandi', ?, ?, ?)"
    )
    .bind(davetId, ozet43, id, onEk + " Dolum 1", T - 60000, T - 54000, k1, cihazId, T - 55000)
    .run();

  await db
    .prepare("INSERT INTO oturum (ozet, kullanici_id, bitis, destek, cihaz_id) VALUES (?, ?, ?, 0, NULL)")
    .bind("ot-" + onEk + "-1", k1, T + 86400000)
    .run();
  await db
    .prepare("INSERT INTO oturum (ozet, kullanici_id, bitis, destek, cihaz_id) VALUES (?, ?, ?, 0, ?)")
    .bind("ot-" + onEk + "-2", k2, T + 86400000, cihazId)
    .run();

  await db
    .prepare("INSERT INTO patron_cihaz (kullanici_id, fcm, gece, olusturma) VALUES (?, ?, 1, ?)")
    .bind(k1, "fcm-tok-" + onEk, T - 30000)
    .run();

  const aracId = id * 100 + 20;
  await db
    .prepare("INSERT INTO arac (id, yaghane_id, veri_sifreli, anahtar_izi, olusturma, guncelleme) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(aracId, id, sifreli, anahtarIzi, T - 40000, T - 35000)
    .run();

  const persId = id * 100 + 21;
  const kartId = id * 100 + 22;
  await db
    .prepare(
      "INSERT INTO personel (id, yaghane_id, ad_sifreli, gorev_sifreli, anahtar_izi, aktif, olusturma, guncelleme) " +
        "VALUES (?, ?, ?, ?, ?, 1, ?, ?)"
    )
    .bind(persId, id, sifreli, sifreli, anahtarIzi, T - 45000, T - 45000)
    .run();
  await db
    .prepare(
      "INSERT INTO personel_kart (id, yaghane_id, personel_id, kart_ozet, kisa_kod, olusturma, iptal_zaman) " +
        "VALUES (?, ?, ?, ?, ?, ?, NULL)"
    )
    .bind(kartId, id, persId, kartOzet43, kod4, T - 44000)
    .run();

  const makineId = id * 100 + 23;
  const tankId = id * 100 + 24;
  await db
    .prepare(
      "INSERT INTO makine (id, yaghane_id, ad, tur, periyot_saat, sayac_baz_saat, sayac_baz_zaman, son_bakim_saat, aktif, surum) " +
        "VALUES (?, ?, 'Dekantör 1', 'DEKANTOR', 500, 120, ?, 100, 1, 2)"
    )
    .bind(makineId, id, T - 80000)
    .run();
  await db
    .prepare("INSERT INTO tank (id, yaghane_id, ad, tur, kapasite_lt, aktif) VALUES (?, ?, 'Tank 1', 'HAK', 10000, 1)")
    .bind(tankId, id)
    .run();

  await db
    .prepare("INSERT INTO ekran_surum (yaghane_id, sayfa, surum, son_zaman) VALUES (?, 'ofis', 'zs-50', ?)")
    .bind(id, T - 5000)
    .run();

  // Operasyonel (silinecek) tablolar
  const ureticiId = id * 100 + 30;
  const kabulId = id * 100 + 31;
  const siraId = id * 100 + 32;
  const cariId = id * 100 + 33;
  const kasaId = id * 100 + 34;

  await db
    .prepare("INSERT INTO uretici (id, yaghane_id, veri_sifreli, olusturma, op_id) VALUES (?, ?, ?, ?, ?)")
    .bind(ureticiId, id, sifreli, T - 20000, "op-ur-" + onEk)
    .run();

  await db
    .prepare(
      "INSERT INTO kabul (id, yaghane_id, gun, plaka_sifreli, tur, brut_kg, dara_kg, net_kg, tartim_kaynak, durum, olusturma, kapanis, olusturan_cihaz_id, olusturan_personel_id) " +
        "VALUES (?, ?, ?, ?, 'parcali', 3500, 1575, 1925, 'KANTAR', 'tamam', ?, ?, ?, ?)"
    )
    .bind(kabulId, id, gun, sifreli, T - 19000, T - 18000, cihazId, persId)
    .run();

  await db
    .prepare("INSERT INTO kabul_meta (kabul_id, yaghane_id, arac_turu_sifreli, olusturma) VALUES (?, ?, ?, ?)")
    .bind(kabulId, id, sifreli, T - 19000)
    .run();

  await db
    .prepare(
      "INSERT INTO sira (" +
        "id, yaghane_id, gun, sira_no, konum, kod, token, ad_sifreli, ad_maske, kasa, kap, kg, durum, gelis, baslama, bitis, yag_kg, " +
        "uretici_id, brut_kg, dara_kg, plaka_sifreli, tartim_kaynak, havuz_no, goz_no, kabul_id, kap_turu, yer_sifreli, bidon_adet, bidon_lt, " +
        "olusturma, olusturan_cihaz_id, olusturan_personel_id, duzeltme_no" +
        ") VALUES (" +
        "?, ?, ?, 1, 1, ?, ?, ?, ?, 40, 'kasa', 1925, 'bitti', ?, ?, ?, 385, " +
        "?, 3500, 1575, ?, 'KANTAR', 1, 2, ?, 'box', ?, 6, 55, ?, ?, ?, 0)"
    )
    .bind(siraId, id, gun, kod4, token22, sifreli, maske, T - 19000, T - 17000, T - 15000, ureticiId, sifreli, kabulId, sifreli, T - 19000, cihazId, persId)
    .run();

  await db
    .prepare(
      "INSERT INTO sira_dolum (sira_id, yaghane_id, tank_lt, bidon_lt, dolu_adet, yarim_lt, teneke16_adet, bidon5_adet, fark_lt, fark_onaylandi, cihaz_id, personel_id, zaman, yesil_fabrika_adet) " +
        "VALUES (?, ?, 385, 55, 6, 55, 0, 0, 0, 0, ?, ?, ?, 1)"
    )
    .bind(siraId, id, cihazId, persId, T - 15000)
    .run();

  await db
    .prepare(
      "INSERT INTO kabul_tartim (id, yaghane_id, kabul_id, sira_id, sira_no, onceki_kg, yeni_kg, fark_kg, yontem, tartim_kaynak, zaman) " +
        "VALUES (?, ?, ?, ?, 1, 3500, 1575, 1925, 'fark', 'KANTAR', ?)"
    )
    .bind(id * 100 + 35, id, kabulId, siraId, T - 18500)
    .run();

  await db
    .prepare(
      "INSERT INTO sms_kuyruk (id, yaghane_id, sira_id, olay_tur, tel_sifreli, durum, deneme, op_id, olusturma_zaman) " +
        "VALUES (?, ?, ?, 'SIKIM_BITTI', ?, 'BEKLIYOR', 0, ?, ?)"
    )
    .bind(id * 100 + 36, id, siraId, sifreli, "op-sms-" + onEk, T - 14000)
    .run();

  await db
    .prepare(
      "INSERT INTO cari_hareket (id, yaghane_id, uretici_id, sira_id, zaman, veri_sifreli, kullanici_id, silindi, op_id) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)"
    )
    .bind(cariId, id, ureticiId, siraId, T - 13000, sifreli, k1, "op-cari-" + onEk)
    .run();

  await db
    .prepare(
      "INSERT INTO kasa_hareket (id, yaghane_id, zaman, gun, veri_sifreli, kaynak, cari_id, kullanici_id, iptal, surum, op_id) " +
        "VALUES (?, ?, ?, ?, ?, 'CARI', ?, ?, 0, 1, ?)"
    )
    .bind(kasaId, id, T - 13000, gun, sifreli, cariId, k1, "op-kasa-cari-" + onEk)
    .run();
  await db
    .prepare(
      "INSERT INTO kasa_hareket (id, yaghane_id, zaman, gun, veri_sifreli, kaynak, cari_id, kullanici_id, iptal, surum, op_id) " +
        "VALUES (?, ?, ?, ?, ?, 'GIRIS', NULL, ?, 0, 1, ?)"
    )
    .bind(kasaId + 1, id, T - 12500, gun, sifreli, k1, "op-kasa-giris-" + onEk)
    .run();

  await db
    .prepare("INSERT INTO gun_kapanis (yaghane_id, gun, veri_sifreli, kullanici_id, zaman, surum) VALUES (?, ?, ?, ?, ?, 1)")
    .bind(id, gun, sifreli, k1, T - 12000)
    .run();

  await db
    .prepare(
      "INSERT INTO stok_hareket (id, yaghane_id, tank_id, zaman, lt, yon, sira_id, uretici_id, aciklama_sifreli, op_id, silindi) " +
        "VALUES (?, ?, ?, ?, 500, 'GIRIS', NULL, NULL, ?, ?, 0)"
    )
    .bind(id * 100 + 37, id, tankId, T - 11000, sifreli, "op-stok-acilis-" + onEk)
    .run();
  await db
    .prepare(
      "INSERT INTO stok_hareket (id, yaghane_id, tank_id, zaman, lt, yon, sira_id, uretici_id, aciklama_sifreli, op_id, silindi) " +
        "VALUES (?, ?, ?, ?, 30, 'GIRIS', ?, ?, ?, ?, 0)"
    )
    .bind(id * 100 + 38, id, tankId, T - 10500, siraId, ureticiId, sifreli, "op-stok-sira-" + onEk)
    .run();

  await db
    .prepare(
      "INSERT INTO ambalaj_hareket (id, yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
        "VALUES (?, ?, 'TENEKE16', 100, 'GIRIS', NULL, ?, ?, ?, 0)"
    )
    .bind(id * 100 + 39, id, sifreli, T - 10000, "op-amb-acilis-" + onEk)
    .run();
  await db
    .prepare(
      "INSERT INTO ambalaj_hareket (id, yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
        "VALUES (?, ?, 'TENEKE16', 2, 'CIKIS', ?, ?, ?, ?, 0)"
    )
    .bind(id * 100 + 40, id, siraId, sifreli, T - 9500, "op-amb-sira-" + onEk)
    .run();

  // YD17.1 (K8d): yeşil bidon stok girişi ve teslimde satış çıkışı (goc-stok-2.sql BIDON_YESIL türü).
  await db
    .prepare(
      "INSERT INTO ambalaj_hareket (id, yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
        "VALUES (?, ?, 'BIDON_YESIL', 20, 'GIRIS', NULL, ?, ?, ?, 0)"
    )
    .bind(id * 100 + 45, id, sifreli, T - 9400, "op-amb-yesil-acilis-" + onEk)
    .run();
  await db
    .prepare(
      "INSERT INTO ambalaj_hareket (id, yaghane_id, tur, adet, yon, sira_id, aciklama_sifreli, zaman, op_id, silindi) " +
        "VALUES (?, ?, 'BIDON_YESIL', 2, 'CIKIS', ?, ?, ?, ?, 0)"
    )
    .bind(id * 100 + 46, id, siraId, sifreli, T - 9300, "op-amb-yesil-sira-" + onEk)
    .run();

  // YD17.1 (K1): gün içi şifreli açılış devri (dünden kalan para), bugün ve dün.
  for (const [g, z] of [[gun, T - 11900], ["2026-12-13", T - 86400000]]) {
    await db
      .prepare("INSERT INTO kasa_acilis (yaghane_id, gun, veri_sifreli, kullanici_id, zaman, surum) VALUES (?, ?, ?, ?, ?, 1)")
      .bind(id, g, sifreli, k1, z)
      .run();
  }

  await db
    .prepare("INSERT INTO pirina (yaghane_id, gun, ton) VALUES (?, ?, 3.2)")
    .bind(id, gun)
    .run();

  await db
    .prepare(
      "INSERT INTO bakim_kayit (id, yaghane_id, makine_id, tur, calisma_saati, durus_dk, veri_sifreli, zaman, op_id, iptal) " +
        "VALUES (?, ?, ?, 'PERIYODIK', 125, 20, ?, ?, ?, 0)"
    )
    .bind(id * 100 + 41, id, makineId, sifreli, T - 9000, "op-bakim-" + onEk)
    .run();

  await db
    .prepare(
      "INSERT INTO olay (id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski, yeni, destek, cihaz_id, personel_id, kabul_id) " +
        "VALUES (?, ?, ?, 'YAG_GIRILDI', ?, ?, ?, NULL, 385, 0, ?, ?, ?)"
    )
    .bind(id * 100 + 42, id, T - 8500, siraId, kasaId, k1, cihazId, persId, kabulId)
    .run();

  await db
    .prepare(
      "INSERT INTO nobet (id, yaghane_id, cihaz_id, personel_id, yontem, baslama, bitis_plan, bitis, bitis_sebep) " +
        "VALUES (?, ?, ?, ?, 'qr', ?, ?, NULL, NULL)"
    )
    .bind(id * 100 + 43, id, cihazId, persId, T - 8000, T + 3600000)
    .run();

  await db
    .prepare("INSERT INTO kod_yedegi (yaghane_id, gun, kod, token, ayrilma) VALUES (?, ?, ?, ?, ?)")
    .bind(id, gun, kod4b, ("yd" + token22).slice(0, 22), T - 7000)
    .run();

  await db
    .prepare("INSERT INTO islem_kaydi (yaghane_id, op_id, durum, sonuc, zaman) VALUES (?, ?, 201, '{}', ?)")
    .bind(id, "op-ik-" + onEk, T - 6000)
    .run();

  await db
    .prepare("INSERT INTO isabet (yaghane_id, gun, n, toplam_mutlak_dk, toplam_isaretli_dk) VALUES (?, ?, 4, 24, 6)")
    .bind(id, gun)
    .run();

  await db
    .prepare("INSERT INTO gun_ozet (yaghane_id, gun, toplam_kg, toplam_yag_kg, islem_sayisi) VALUES (?, ?, 1925, 385, 1)")
    .bind(id, gun)
    .run();

  await db
    .prepare(
      "INSERT INTO hata_kaydi (id, yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, sayi, ilk_zaman, son_zaman) " +
        "VALUES (?, ?, ?, ?, 'ofis', 'yeni', 'ofis', 'api', 'deneme hata', 1, ?, ?)"
    )
    .bind(id * 100 + 44, id, gun, "imza-" + onEk, T - 5000, T - 4000)
    .run();
}

// 19 Aralık denemesinde açılmış olabilecek 5 test aracı (45 TST 101–105); plaka yalnız şifreli nesnenin içindedir.
async function denemeAraclariEkle(db, yaghaneId) {
  for (let i = 1; i <= 5; i++) {
    await db
      .prepare("INSERT INTO arac (id, yaghane_id, veri_sifreli, anahtar_izi, olusturma, guncelleme) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(yaghaneId * 100 + 60 + i, yaghaneId, "1.TST10" + i + "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "iz-eski-anahtar", T - 3600000, T - 3600000)
      .run();
  }
}

async function globalDoldur(db) {
  await db
    .prepare("INSERT INTO destek_konsol (ozet, bitis) VALUES ('dk-ozet-1', ?)")
    .bind(T + 3600000)
    .run();
  await db
    .prepare("INSERT INTO giris_deneme (anahtar, zaman) VALUES ('i:test', ?)")
    .bind(T - 1000)
    .run();
  await db
    .prepare("INSERT INTO sayac (gun, n) VALUES ('2026-12-15', 42)")
    .run();
}

async function tabloSayisi(db, tablo, yaghaneId) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM " + tablo + " WHERE yaghane_id = ?").bind(yaghaneId).first();
  return Number(r.n);
}

async function tumAnlikGoruntu(db) {
  const out = {};
  const tabs = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
  for (const t of tabs.results) {
    if (t.name === "goc_temizle_ortahan_bekci") {
      continue;
    }
    const rows = await db.prepare("SELECT * FROM " + t.name).all();
    out[t.name] = rows.results;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1) NORMAL ÇALIŞMA (TAM 1 EŞLEŞME) + 2. FABRİKA + 7B DOĞRULAMASI
// ---------------------------------------------------------------------------
{
  const db = yeniDb();
  const fk = await db.prepare("PRAGMA foreign_keys").first();
  esit(fk.foreign_keys, 1, "PRAGMA foreign_keys = ON aktif");

  await fabrikaKurVeDoldur(db, {
    id: 10,
    ad: "Ortahan Zeytin Yağı Fabrikası",
    kisaAd: "ortahan",
    onEk: "ort",
    duraklama: T - 3000,
    okunan1: 42,
    okunan2: 17,
  });
  await fabrikaKurVeDoldur(db, {
    id: 20,
    ad: "Ege Zeytin Yağhanesi",
    kisaAd: "egeyag",
    onEk: "ege",
    duraklama: T - 2000,
    okunan1: 88,
    okunan2: 19,
  });
  await denemeAraclariEkle(db, 10);
  await globalDoldur(db);

  esit(await tabloSayisi(db, "arac", 10), 6, "İE-1: temizlik öncesi Ortahan'da 1 kayıtlı + 5 deneme aracı (45 TST 101–105)");
  const egeAracOnce = await tabloSayisi(db, "arac", 20);
  const egePersonelOnce = await tabloSayisi(db, "personel", 20);
  const egeKartOnce = await tabloSayisi(db, "personel_kart", 20);
  check(egeAracOnce > 0 && egePersonelOnce > 0 && egeKartOnce > 0, "İE-1: 2. fabrikanın arac/personel/personel_kart satırları temizlik öncesi dolu");
  const ortCihazOnceIE1 = (await db.prepare("SELECT * FROM cihaz WHERE yaghane_id = 10 ORDER BY id").all()).results;
  const tumKullaniciOnceIE1 = (await db.prepare("SELECT id, yaghane_id, kullanici_adi, sifre_ozeti, rol, patron FROM kullanici ORDER BY id").all()).results;

  const ortYaghaneOnce = await db.prepare("SELECT * FROM yaghane WHERE id = 10").first();
  const ortKullanicilarOnce = (await db.prepare("SELECT * FROM kullanici WHERE yaghane_id = 10 ORDER BY id").all()).results;
  const egeYaghaneOnce = await db.prepare("SELECT * FROM yaghane WHERE id = 20").first();
  const egeKullanicilarOnce = (await db.prepare("SELECT * FROM kullanici WHERE yaghane_id = 20 ORDER BY id").all()).results;

  const ortKalacakOnce = {};
  for (const t of KALACAK_YAGHANE_TABLOLARI) {
    ortKalacakOnce[t] = (await db.prepare("SELECT * FROM " + t + " WHERE yaghane_id = 10 ORDER BY rowid").all()).results;
  }
  const ortOturumOnce = (
    await db.prepare("SELECT * FROM oturum WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = 10) ORDER BY ozet").all()
  ).results;
  const ortPatronOnce = (
    await db.prepare("SELECT * FROM patron_cihaz WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = 10) ORDER BY fcm").all()
  ).results;

  const egeTumOnce = {};
  for (const t of [...SILINECEK_TABLOLAR, ...KALACAK_YAGHANE_TABLOLARI]) {
    egeTumOnce[t] = (await db.prepare("SELECT * FROM " + t + " WHERE yaghane_id = 20 ORDER BY rowid").all()).results;
  }
  const globalOnce = {};
  for (const t of GLOBAL_TABLOLAR) {
    globalOnce[t] = (await db.prepare("SELECT * FROM " + t + " ORDER BY rowid").all()).results;
  }

  // Temizlik öncesi Ortahan'ın 21 silinecek tablosunun hepsi dolu olmalı
  for (const t of SILINECEK_TABLOLAR) {
    check((await tabloSayisi(db, t, 10)) > 0, "temizlik öncesi Ortahan " + t + " dolu");
  }

  // Çalıştır ve günlük SELECT çıktılarını denetle
  const gunluk = await temizligiCalistirVeLogla(db);
  esit(gunluk.length, 7, "günlükte 7 SELECT bloğu var (hedef_fabrika, once_*, sonra_*)");
  esit(gunluk[0].length, 1, "hedef_fabrika tam 1 satır döner");
  esit(gunluk[0][0].kisa_ad, "ortahan", "hedef_fabrika kisa_ad = ortahan");
  // +1: ambalaj_hareket_bidon_yesil doğrulama satırı (YD17.1).
  esit(gunluk[1].length, SILINECEK_TABLOLAR.length + 1, "once_silinecek tabloların tamamını ve yeşil bidon satırını listeler");
  esit(gunluk[3][0].en_yuksek_olay_son_okunan, 42, "once_durum günlükte en_yuksek_olay_son_okunan = 42");
  esit(gunluk[4].length, SILINECEK_TABLOLAR.length + 1, "sonra_silinecek tabloların tamamını ve yeşil bidon satırını listeler");
  check(
    gunluk[4].every((r) => Number(r.satir) === 0),
    "sonra_silinecek günlük satırlarının tamamı 0"
  );
  esit(gunluk[6][0].duraklama, null, "sonra_durum günlükte duraklama = NULL");

  // İE-1: günlükte yeni tablolar silinecekler arasında (sonra 0), kalacaklar arasında değil
  const ie1Tablolar = ["personel_kart", "personel", "arac"];
  const onceIE1 = gunluk[1].filter((r) => ie1Tablolar.includes(r.tablo)).map((r) => [r.tablo, Number(r.satir)]);
  esit(onceIE1, [["personel_kart", 1], ["personel", 1], ["arac", 6]], "İE-1: once_silinecek günlüğü personel_kart 1, personel 1, arac 6");
  const sonraIE1 = gunluk[4].filter((r) => ie1Tablolar.includes(r.tablo)).map((r) => [r.tablo, Number(r.satir)]);
  esit(sonraIE1, [["personel_kart", 0], ["personel", 0], ["arac", 0]], "İE-1: sonra_silinecek günlüğü personel_kart/personel/arac = 0");
  check(
    !gunluk[2].some((r) => ie1Tablolar.includes(r.tablo)) && !gunluk[5].some((r) => ie1Tablolar.includes(r.tablo)),
    "İE-1: once_kalacak / sonra_kalacak günlüğünde arac, personel, personel_kart yok"
  );

  // YD17.1: kasa_acilis ve yeşil bidon (BIDON_YESIL) günlükte önce dolu, sonra 0
  const yd171 = ["kasa_acilis", "ambalaj_hareket", "ambalaj_hareket_bidon_yesil"];
  esit(
    gunluk[1].filter((r) => yd171.includes(r.tablo)).map((r) => [r.tablo, Number(r.satir)]),
    [["kasa_acilis", 2], ["ambalaj_hareket", 4], ["ambalaj_hareket_bidon_yesil", 2]],
    "YD17.1: once_silinecek günlüğü kasa_acilis 2, ambalaj_hareket 4 (2'si BIDON_YESIL)"
  );
  esit(
    gunluk[4].filter((r) => yd171.includes(r.tablo)).map((r) => [r.tablo, Number(r.satir)]),
    [["kasa_acilis", 0], ["ambalaj_hareket", 0], ["ambalaj_hareket_bidon_yesil", 0]],
    "YD17.1: sonra_silinecek günlüğü kasa_acilis, ambalaj_hareket ve BIDON_YESIL = 0"
  );
  check(!gunluk[2].some((r) => yd171.includes(r.tablo)) && !gunluk[5].some((r) => yd171.includes(r.tablo)), "YD17.1: kasa_acilis kalacaklar günlüğünde yok");
  esit(Number((await db.prepare("SELECT COUNT(*) AS n FROM kasa_acilis WHERE yaghane_id = 10").first()).n), 0, "YD17.1: Ortahan kasa_acilis satırları (bugün + dün) silindi");
  esit(
    Number((await db.prepare("SELECT COUNT(*) AS n FROM ambalaj_hareket WHERE yaghane_id = 10 AND tur = 'BIDON_YESIL'").first()).n),
    0,
    "YD17.1: Ortahan ambalaj_hareket BIDON_YESIL satırları (giriş + satış çıkışı) silindi"
  );
  esit(Number((await db.prepare("SELECT COUNT(*) AS n FROM kasa_acilis WHERE yaghane_id = 20").first()).n), 2, "YD17.1: 2. fabrika kasa_acilis satırları (2) yerinde");
  esit(
    (await db.prepare("SELECT id, tur, adet, yon FROM ambalaj_hareket WHERE yaghane_id = 20 AND tur = 'BIDON_YESIL' ORDER BY id").all()).results,
    [{ id: 2045, tur: "BIDON_YESIL", adet: 20, yon: "GIRIS" }, { id: 2046, tur: "BIDON_YESIL", adet: 2, yon: "CIKIS" }],
    "YD17.1: 2. fabrika BIDON_YESIL satırları birebir yerinde"
  );
  // Pilot sabahı aynı gün için yeni açılış devri yazılabilir (birincil anahtar boşaldı).
  await db
    .prepare("INSERT INTO kasa_acilis (yaghane_id, gun, veri_sifreli, kullanici_id, zaman, surum) VALUES (10, '2026-12-14', '1.YENI', 1001, ?, 1)")
    .bind(T)
    .run();
  esit(Number((await db.prepare("SELECT COUNT(*) AS n FROM kasa_acilis WHERE yaghane_id = 10").first()).n), 1, "YD17.1: temizlikten sonra aynı gün için yeni açılış devri yazılabildi");
  await db.prepare("DELETE FROM kasa_acilis WHERE yaghane_id = 10").run();

  // İE-1: Ortahan'ın eski anahtarlı şifreli alanları hiçbir satırda kalmadı
  const ortSifreliKalan = await db
    .prepare(
      "SELECT (SELECT COUNT(*) FROM arac WHERE yaghane_id = 10 AND veri_sifreli IS NOT NULL) + " +
        "(SELECT COUNT(*) FROM personel WHERE yaghane_id = 10 AND (ad_sifreli IS NOT NULL OR gorev_sifreli IS NOT NULL)) AS n"
    )
    .first();
  esit(Number(ortSifreliKalan.n), 0, "İE-1: Ortahan arac.veri_sifreli ve personel.ad_sifreli/gorev_sifreli kalmadı");
  const yetimKart = await db.prepare("SELECT COUNT(*) AS n FROM personel_kart WHERE personel_id NOT IN (SELECT id FROM personel)").first();
  esit(Number(yetimKart.n), 0, "İE-1: personeli silinmiş yetim personel_kart kalmadı");

  // İE-1: 2. fabrikanın aynı tablolardaki satırları yerinde
  esit(await tabloSayisi(db, "arac", 20), egeAracOnce, "İE-1: 2. fabrika arac satır sayısı aynı");
  esit(await tabloSayisi(db, "personel", 20), egePersonelOnce, "İE-1: 2. fabrika personel satır sayısı aynı");
  esit(await tabloSayisi(db, "personel_kart", 20), egeKartOnce, "İE-1: 2. fabrika personel_kart satır sayısı aynı");

  // İE-1: korunan cihaz ve kullanici (7B dışındaki sütunlar) değişmedi
  esit(
    (await db.prepare("SELECT * FROM cihaz WHERE yaghane_id = 10 ORDER BY id").all()).results,
    ortCihazOnceIE1,
    "İE-1: Ortahan cihaz satırları (ortak işareti dahil) personel silinince değişmedi"
  );
  esit(
    (await db.prepare("SELECT id, yaghane_id, kullanici_adi, sifre_ozeti, rol, patron FROM kullanici ORDER BY id").all()).results,
    tumKullaniciOnceIE1,
    "İE-1: bütün kullanici satırları (kimlik, ad, şifre özeti, rol, patron) değişmedi"
  );

  // İE-1: pilot sabahı yeni anahtarla aynı kısa kart koduyla yeni personel ve kart açılabilir (benzersiz indeks boşaldı)
  await db
    .prepare(
      "INSERT INTO personel (id, yaghane_id, ad_sifreli, gorev_sifreli, anahtar_izi, aktif, olusturma, guncelleme) " +
        "VALUES (1021, 10, '1.YENI', NULL, 'iz-yeni', 1, ?, ?)"
    )
    .bind(T, T)
    .run();
  await db
    .prepare(
      "INSERT INTO personel_kart (id, yaghane_id, personel_id, kart_ozet, kisa_kod, olusturma, iptal_zaman) " +
        "VALUES (1022, 10, 1021, ?, ?, ?, NULL)"
    )
    .bind("ortbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", String(1000 + 10 * 111).slice(0, 4), T)
    .run();
  esit(await tabloSayisi(db, "personel_kart", 10), 1, "İE-1: aynı kart özeti ve kısa kodla yeni kart açılabildi");
  await db.prepare("DELETE FROM personel_kart WHERE id = 1022").run();
  await db.prepare("DELETE FROM personel WHERE id = 1021").run();
  esit(gunluk[6][0].en_yuksek_olay_son_okunan, 0, "sonra_durum günlükte en_yuksek_olay_son_okunan = 0");

  // FK bütünlüğü ve bekçi tablosunun silindiği
  const fkKontrol = await db.prepare("PRAGMA foreign_key_check").all();
  esit(fkKontrol.results, [], "temizlik sonrası PRAGMA foreign_key_check temiz");
  const bekciVar = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'goc_temizle_ortahan_bekci'").first();
  esit(bekciVar, null, "bekçi tablosu temizlik sonunda kaldırılmış");

  // Ortahan silinecek 21 tablo = 0
  for (const t of SILINECEK_TABLOLAR) {
    esit(await tabloSayisi(db, t, 10), 0, "temizlik sonrası Ortahan " + t + " = 0");
  }

  // Ortahan kalacak tablolar birebir aynı (kullanici hariç — kullanici 7B ile ayrı denetlenir)
  for (const t of KALACAK_YAGHANE_TABLOLARI) {
    if (t === "kullanici") {
      continue;
    }
    const sonra = (await db.prepare("SELECT * FROM " + t + " WHERE yaghane_id = 10 ORDER BY rowid").all()).results;
    esit(sonra, ortKalacakOnce[t], "Ortahan " + t + " birebir korundu");
  }
  const ortOturumSonra = (
    await db.prepare("SELECT * FROM oturum WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = 10) ORDER BY ozet").all()
  ).results;
  const ortPatronSonra = (
    await db.prepare("SELECT * FROM patron_cihaz WHERE kullanici_id IN (SELECT id FROM kullanici WHERE yaghane_id = 10) ORDER BY fcm").all()
  ).results;
  esit(ortOturumSonra, ortOturumOnce, "Ortahan oturum satırları birebir korundu");
  esit(ortPatronSonra, ortPatronOnce, "Ortahan patron_cihaz satırları birebir korundu");

  // Karar 7B: Ortahan yaghane.duraklama = NULL, diğer TÜM sütunlar birebir aynı
  const ortYaghaneSonra = await db.prepare("SELECT * FROM yaghane WHERE id = 10").first();
  esit(ortYaghaneSonra.duraklama, null, "7B: Ortahan yaghane.duraklama = NULL sıfırlandı");
  esit(
    { ...ortYaghaneSonra, duraklama: ortYaghaneOnce.duraklama },
    ortYaghaneOnce,
    "7B: Ortahan yaghane diğer TÜM ayar/fiyat/anahtar_izi/SMS sütunları birebir aynı"
  );

  // Karar 7B: Ortahan kullanici.olay_son_okunan = 0, diğer TÜM sütunlar birebir aynı
  const ortKullanicilarSonra = (await db.prepare("SELECT * FROM kullanici WHERE yaghane_id = 10 ORDER BY id").all()).results;
  esit(ortKullanicilarSonra.length, ortKullanicilarOnce.length, "Ortahan kullanıcı sayısı aynı");
  for (let i = 0; i < ortKullanicilarOnce.length; i++) {
    esit(ortKullanicilarSonra[i].olay_son_okunan, 0, "7B: Ortahan kullanici[" + i + "].olay_son_okunan = 0");
    esit(
      { ...ortKullanicilarSonra[i], olay_son_okunan: ortKullanicilarOnce[i].olay_son_okunan },
      ortKullanicilarOnce[i],
      "7B: Ortahan kullanici[" + i + "] diğer TÜM sütunları birebir aynı"
    );
  }

  // 2. fabrika (egeyag): hiçbir satır ve hiçbir sütun değişmemiş (duraklama ve olay_son_okunan DAHİL!)
  const egeYaghaneSonra = await db.prepare("SELECT * FROM yaghane WHERE id = 20").first();
  const egeKullanicilarSonra = (await db.prepare("SELECT * FROM kullanici WHERE yaghane_id = 20 ORDER BY id").all()).results;
  esit(egeYaghaneSonra, egeYaghaneOnce, "2. fabrika yaghane (duraklama dahil) birebir değişmedi");
  esit(egeKullanicilarSonra, egeKullanicilarOnce, "2. fabrika kullanici (olay_son_okunan dahil) birebir değişmedi");
  for (const t of [...SILINECEK_TABLOLAR, ...KALACAK_YAGHANE_TABLOLARI]) {
    const sonra = (await db.prepare("SELECT * FROM " + t + " WHERE yaghane_id = 20 ORDER BY rowid").all()).results;
    esit(sonra, egeTumOnce[t], "2. fabrika " + t + " tek satır bile değişmedi");
  }

  // Global tablolar değişmemiş
  for (const t of GLOBAL_TABLOLAR) {
    const sonra = (await db.prepare("SELECT * FROM " + t + " ORDER BY rowid").all()).results;
    esit(sonra, globalOnce[t], "global " + t + " birebir değişmedi");
  }

  // İkinci kez çalıştırma (idempotent — hatasız geçer ve hiçbir şeye zarar vermez)
  const ikinci = await temizligiCalistirVeLogla(db);
  check(
    ikinci[4].every((r) => Number(r.satir) === 0),
    "ikinci çalıştırma (idempotent) hatasız ve tüm silinecekler 0"
  );
  esit(await db.prepare("SELECT * FROM yaghane WHERE id = 20").first(), egeYaghaneOnce, "ikinci çalıştırmada 2. fabrika yine korunur");
}

// ---------------------------------------------------------------------------
// 2) CANLI D1 UYUMU: bildirim_abone ve fcm_abone YOKKEN hatasız çalışır (Karar 6B)
// ---------------------------------------------------------------------------
{
  const db = yeniDb();
  db.exec("DROP TABLE bildirim_abone; DROP TABLE fcm_abone;");
  await fabrikaKurVeDoldur(db, {
    id: 10,
    ad: "Ortahan Zeytin Yağı",
    kisaAd: "ortahan",
    onEk: "ortc",
    duraklama: T - 1000,
    okunan1: 9,
    okunan2: 3,
  });
  let hata = null;
  try {
    db.exec(temizlikSql);
  } catch (e) {
    hata = e;
  }
  esit(hata, null, "canlı D1 uyumu: bildirim_abone ve fcm_abone yokken temizlik SQL hatasız çalışır");
  esit(await tabloSayisi(db, "sira", 10), 0, "canlı D1 uyumu: Ortahan sira = 0");
  esit(await tabloSayisi(db, "sira_dolum", 10), 0, "canlı D1 uyumu: Ortahan sira_dolum = 0");
  esit(await tabloSayisi(db, "arac", 10), 0, "canlı D1 uyumu: Ortahan arac = 0");
  esit(await tabloSayisi(db, "personel", 10), 0, "canlı D1 uyumu: Ortahan personel = 0");
  esit(await tabloSayisi(db, "personel_kart", 10), 0, "canlı D1 uyumu: Ortahan personel_kart = 0");
  esit((await db.prepare("SELECT duraklama FROM yaghane WHERE id = 10").first()).duraklama, null, "canlı D1 uyumu: duraklama = NULL");
}

// ---------------------------------------------------------------------------
// 3) 0 EŞLEŞME SENARYOSU: CHECK bekçisi durur, tek satır bile silinmez
// ---------------------------------------------------------------------------
{
  const db = yeniDb();
  await fabrikaKurVeDoldur(db, {
    id: 20,
    ad: "Ege Zeytin Yağhanesi",
    kisaAd: "egeyag",
    onEk: "ege0",
    duraklama: T - 2000,
    okunan1: 55,
    okunan2: 12,
  });
  await globalDoldur(db);
  const once = await tumAnlikGoruntu(db);

  let hata = null;
  try {
    db.exec(temizlikSql);
  } catch (e) {
    hata = String(e && e.message);
  }
  check(Boolean(hata) && /CHECK constraint failed/i.test(hata), "0 eşleşme: CHECK bekçisiyle durdu (" + hata + ")");
  const sonra = await tumAnlikGoruntu(db);
  esit(sonra, once, "0 eşleşme: hiçbir tablodan tek satır bile silinmedi/değişmedi");
}

// ---------------------------------------------------------------------------
// 4) 2 EŞLEŞME SENARYOSU: CHECK bekçisi durur, tek satır bile silinmez
// ---------------------------------------------------------------------------
{
  const db = yeniDb();
  await fabrikaKurVeDoldur(db, {
    id: 10,
    ad: "Ortahan Zeytin Yağı Fabrikası",
    kisaAd: "ortahan",
    onEk: "ort1",
    duraklama: T - 3000,
    okunan1: 42,
    okunan2: 17,
  });
  await fabrikaKurVeDoldur(db, {
    id: 11,
    ad: "Ortahan Deneme Şubesi",
    kisaAd: "ortahan2",
    onEk: "ort2",
    duraklama: T - 2500,
    okunan1: 31,
    okunan2: 11,
  });
  await fabrikaKurVeDoldur(db, {
    id: 20,
    ad: "Ege Zeytin Yağhanesi",
    kisaAd: "egeyag",
    onEk: "ege2",
    duraklama: T - 2000,
    okunan1: 88,
    okunan2: 19,
  });
  await globalDoldur(db);
  const once = await tumAnlikGoruntu(db);

  let hata = null;
  try {
    db.exec(temizlikSql);
  } catch (e) {
    hata = String(e && e.message);
  }
  check(Boolean(hata) && /CHECK constraint failed/i.test(hata), "2 eşleşme: CHECK bekçisiyle durdu (" + hata + ")");
  const sonra = await tumAnlikGoruntu(db);
  esit(sonra, once, "2 eşleşme: hiçbir fabrikanın hiçbir tablosundan tek satır bile silinmedi/değişmedi");
}

// ---------------------------------------------------------------------------
// 5) YD17.1 ÖN KOŞUL: goc-kasa-acilis.sql uygulanmamışsa (kasa_acilis yok) tek satır silinmeden durur
// ---------------------------------------------------------------------------
{
  const db = yeniDb();
  await fabrikaKurVeDoldur(db, {
    id: 10,
    ad: "Ortahan Zeytin Yağı Fabrikası",
    kisaAd: "ortahan",
    onEk: "ortk",
    duraklama: T - 3000,
    okunan1: 42,
    okunan2: 17,
  });
  db.exec("DROP TABLE kasa_acilis;");
  await globalDoldur(db);
  const once = await tumAnlikGoruntu(db);
  let hata = null;
  try {
    db.exec(temizlikSql);
  } catch (e) {
    hata = String(e && e.message);
  }
  check(Boolean(hata) && /no such table: kasa_acilis/i.test(hata), "kasa_acilis yokken temizlik durur (" + hata + ")");
  esit(await tumAnlikGoruntu(db), once, "kasa_acilis yokken hiçbir tablodan tek satır silinmedi/değişmedi");
}

if (bad > 0) {
  console.log("FAIL " + (n - bad) + "/" + n + " Ortahan deneme verisi temizliği");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " Ortahan deneme verisi temizliği");
