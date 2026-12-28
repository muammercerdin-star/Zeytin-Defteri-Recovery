-- Yağhane sırası (İP9-A) — Cloudflare D1 şeması.
-- En az veri: sunucuda okunabilir kişisel veri yok. Görünen ad yalnız fabrika anahtarıyla şifreli (ad_sifreli)
-- durur ve 24 saat sonra silinir. Telefon numarası sunucuya hiç gelmez; elle giriş için yalnız son 2 hanenin
-- tuzlu HMAC özeti tutulur (o da 24 saat sonra silinir). Satırlar 90 gün sonra silinir, isimsiz gün toplamı kalır.
-- Bu dosya canlı veritabanına KULLANICI tarafından uygulanır (KURULUM.md).

CREATE TABLE IF NOT EXISTS yaghane (
  id INTEGER PRIMARY KEY,
  ad TEXT NOT NULL,
  kisa_ad TEXT NOT NULL UNIQUE CHECK (kisa_ad GLOB '[a-z0-9]*' AND length(kisa_ad) BETWEEN 2 AND 32),
  kapasite_kg_saat INTEGER NOT NULL DEFAULT 1200 CHECK (kapasite_kg_saat BETWEEN 100 AND 20000),
  gun_baslangic TEXT NOT NULL DEFAULT '05:00',
  -- Fabrika anahtarının parmak izi (anahtarın kendisi değil): cihaz doğru anahtarı taşıyor mu diye bakılır.
  anahtar_izi TEXT,
  olusturma INTEGER NOT NULL,
  -- Sıra duraklatıldıysa o an (ms; arıza/mola). NULL = çalışıyor. Var olan veritabanına goc-durakla.sql ekler.
  duraklama INTEGER,
  -- Sıkım sonucu ayarları (goc-sonuc.sql): yağ birimi (NULL = litre) ve fabrikanın hak yağı oranı (%; NULL = ücret
  -- parayla alınır, hak yağı yok).
  yag_birimi TEXT CHECK (yag_birimi IS NULL OR yag_birimi IN ('litre', 'kg')),
  hak_orani REAL CHECK (hak_orani IS NULL OR (hak_orani >= 0 AND hak_orani <= 50)),
  -- Sıkım ücreti, zeytin kilosu başına TL (goc-ucret.sql). Boş = ücret yok.
  ucret_kg REAL CHECK (ucret_kg IS NULL OR (ucret_kg >= 0 AND ucret_kg <= 1000)),
  -- Patron ayarları (goc-patron.sql). Hat durdu eşiği dakika (NULL = hat uyarısı kapalı); kantar ve kasa özellikleri varsayılan
  -- kapalı (0). Kişisel veri değil.
  hat_esik_dk INTEGER CHECK (hat_esik_dk IS NULL OR hat_esik_dk BETWEEN 15 AND 600),
  kantar_acik INTEGER NOT NULL DEFAULT 0,
  kasa_acik INTEGER NOT NULL DEFAULT 0,
  -- Teslimde fabrikadan verilen 16 lt teneke ve 5 lt bidon fiyatı, kuruş (goc-cari.sql). Tarife gibi anonim; boş = yok.
  teneke16_kurus INTEGER CHECK (teneke16_kurus IS NULL OR (teneke16_kurus >= 0 AND teneke16_kurus <= 10000000)),
  bidon5_kurus INTEGER CHECK (bidon5_kurus IS NULL OR (bidon5_kurus >= 0 AND bidon5_kurus <= 10000000)),
  -- Makine ve bakım takibi (goc-bakim.sql, T13): varsayılan kapalı (0).
  bakim_acik INTEGER NOT NULL DEFAULT 0 CHECK (bakim_acik IN (0, 1))
);

CREATE TABLE IF NOT EXISTS kullanici (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  kullanici_adi TEXT NOT NULL UNIQUE,
  sifre_ozeti TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('ofis', 'havuzcu')),
  -- Patron = rol 'ofis' ve patron = 1 (goc-patron.sql). Rol CHECK'i SQLite'ta sonradan değişmediği için yeni rol
  -- açılmaz. olay_son_okunan: patronun okuduğu son olay kimliği (okunmamış sayısı için).
  patron INTEGER NOT NULL DEFAULT 0,
  olay_son_okunan INTEGER NOT NULL DEFAULT 0
);

-- Patronun telefon bildirim kaydı (goc-patron.sql; uçları Faz 3'te). fcm cihazın Firebase kayıt anahtarıdır (bir
-- cihaz tanımlayıcısı), isim/telefon değildir. gece = 1: gece (22:00–05:00) de bildirim alır.
CREATE TABLE IF NOT EXISTS patron_cihaz (
  kullanici_id INTEGER NOT NULL REFERENCES kullanici(id),
  fcm TEXT NOT NULL,
  gece INTEGER NOT NULL DEFAULT 1,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (kullanici_id, fcm)
);

-- Denetim olayları (goc-olay.sql): sunucu yazar, patron okur. KİŞİSEL VERİ YOK: yalnız kod, kimlik (sayı) ve
-- eski/yeni sayı (kg). İsim, telefon, plaka ya da tutar yazılmaz. 90 gün sonra silinir (temizlik.mjs).
CREATE TABLE IF NOT EXISTS olay (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  -- Kod listesi T3a'da sonraki fazların kodlarıyla genişledi (goc-olay-kod.sql tabloyu bu CHECK ile yeniden kurar).
  kod TEXT NOT NULL CHECK (kod IN (
    'IPTAL', 'KILO_DEGISTI', 'TARIFE_ALTI', 'KASA_SILINDI', 'HAT_DURDU', 'RANDIMAN',
    'CARI_DUZELTME', 'KASA_EZILDI', 'KAPANIS_DEGISTI', 'STOK_UYARI', 'TARTIM_DEGISTI',
    'BAKIM_UYARI', 'ARIZA_KAYDI'
  )),
  sira_id INTEGER,
  kasa_id INTEGER,
  kullanici_id INTEGER,
  eski REAL,
  yeni REAL
);
CREATE INDEX IF NOT EXISTS olay_yaghane ON olay (yaghane_id, id);

CREATE TABLE IF NOT EXISTS sira (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL REFERENCES yaghane(id),
  gun TEXT NOT NULL,
  -- Çiftçinin fiş numarası: sabit kalır. Sırayı değiştirmek yalnız konumu değiştirir.
  sira_no INTEGER NOT NULL,
  konum REAL NOT NULL,
  kod TEXT NOT NULL CHECK (length(kod) = 4),
  token TEXT NOT NULL UNIQUE CHECK (length(token) = 22),
  ad_sifreli TEXT CHECK (ad_sifreli IS NULL OR length(ad_sifreli) <= 160),
  -- Sıra listesi maskesi ("Al* Özd**"), liste anahtarıyla şifreli; anahtar yalnız fiş QR'ının # parçasında. 24 saatte silinir.
  ad_maske TEXT CHECK (ad_maske IS NULL OR length(ad_maske) <= 100),
  bul_tuz TEXT,
  bul_ozet TEXT,
  kasa INTEGER NOT NULL CHECK (kasa BETWEEN 0 AND 500),
  -- Kap: kasa (NULL da kasa sayılır), cuval ya da dokme (traktör/römork; adet 0). goc-kap.sql ekler.
  kap TEXT CHECK (kap IS NULL OR kap IN ('kasa', 'cuval', 'dokme')),
  -- Sıkım sonucu (goc-sonuc.sql): asit (%), hak yağı (yazıldığı andaki oranla dondurulur) ve teslim anı (ms).
  asit REAL CHECK (asit IS NULL OR (asit >= 0 AND asit <= 10)),
  hak_yag REAL CHECK (hak_yag IS NULL OR hak_yag >= 0),
  teslim INTEGER,
  -- Sıkım ücreti TL/kg, sıkım bitince o anki fiyatla dondurulur (goc-ucret.sql). Ücret = kg × ucret_kg.
  ucret_kg REAL CHECK (ucret_kg IS NULL OR (ucret_kg >= 0 AND ucret_kg <= 1000)),
  kg REAL NOT NULL CHECK (kg > 0 AND kg <= 100000),
  durum TEXT NOT NULL CHECK (durum IN ('sirada', 'isleniyor', 'bitti', 'iptal')),
  gelis INTEGER NOT NULL,
  baslama INTEGER,
  bitis INTEGER,
  yag_kg REAL CHECK (yag_kg IS NULL OR yag_kg >= 0),
  -- Müşteri eklenirken çiftçiye söylenen tahmini başlama anı (ms). Gerçek başlama ile farkı pilotta ölçülür.
  tahmin_baslama INTEGER,
  -- Teslimde seçilen üretici (goc-cari.sql): düz kimlik, isim değil. İsim uretici.veri_sifreli içinde şifreli.
  uretici_id INTEGER,
  -- Kantar tartımı (goc-kantar.sql): brüt / ara / dara kg düz, plaka fabrika anahtarıyla şifreli (24 saatte silinir).
  brut_kg REAL CHECK (brut_kg IS NULL OR (brut_kg > 0 AND brut_kg <= 200000)),
  ara_kg REAL CHECK (ara_kg IS NULL OR (ara_kg >= 0 AND ara_kg <= 200000)),
  dara_kg REAL CHECK (dara_kg IS NULL OR (dara_kg >= 0 AND dara_kg <= 200000)),
  plaka_sifreli TEXT CHECK (plaka_sifreli IS NULL OR length(plaka_sifreli) <= 120),
  tartim_kaynak TEXT CHECK (tartim_kaynak IS NULL OR tartim_kaynak IN ('ELLE', 'KANTAR')),
  -- YD70-B2 için hazır sütunlar (goc-havuz.sql).
  dokuldu_ms INTEGER,
  havuz_rev INTEGER NOT NULL DEFAULT 0,
  -- "TV'de adı görünmesin" (ad_gizli) sütununu goc-ad-gizli.sql ekler.
  UNIQUE (yaghane_id, gun, kod),
  UNIQUE (yaghane_id, gun, sira_no)
);
CREATE INDEX IF NOT EXISTS sira_gun ON sira (yaghane_id, gun);
CREATE INDEX IF NOT EXISTS sira_durum ON sira (yaghane_id, durum);
CREATE INDEX IF NOT EXISTS sira_gelis ON sira (gelis);

-- Üretici (müşteri) kartı ve cari hesap (goc-cari.sql, T3a). Ad, köy, not ve her hareketin türü, tutarı (kuruş),
-- yönü (B/A), ödeme şekli ve açıklaması tarayıcıda fabrika anahtarıyla şifrelenir; sunucu okuyamaz, bakiye
-- hesaplamaz. Düzeltme silme değil ters kayıttır (ters_id = düzeltilen satır; bir satır bir kez düzeltilir).
-- silindi = 1 yalnız 30 dakika içinde geri alınan teslimin satırlarıdır. Yabancı anahtar yok: sira 90 günde silinir.
CREATE TABLE IF NOT EXISTS uretici (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  olusturma INTEGER NOT NULL,
  op_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS cari_hareket (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  uretici_id INTEGER NOT NULL,
  sira_id INTEGER,
  zaman INTEGER NOT NULL,
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  ters_id INTEGER UNIQUE,
  kullanici_id INTEGER,
  silindi INTEGER NOT NULL DEFAULT 0 CHECK (silindi IN (0, 1)),
  op_id TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS uretici_yaghane ON uretici (yaghane_id, id);
CREATE INDEX IF NOT EXISTS cari_uretici ON cari_hareket (yaghane_id, uretici_id);
CREATE INDEX IF NOT EXISTS cari_yaghane ON cari_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS cari_sira ON cari_hareket (sira_id);

-- Kasa defteri ve gün sonu kapanışı (goc-kasa.sql, T4a). Yön, kategori, tutar (kuruş), ödeme şekli, açıklama, iptal
-- sebebi ve kapanış rakamları tarayıcıda fabrika anahtarıyla şifrelenir; sunucu toplam ya da fark hesaplamaz.
-- Düz: kimlikler, zaman, kasa günü, kaynak (CARI / MASRAF / GIRIS), cari_id (satırı doğuran cari hareketi), iptal,
-- sürüm. Satır silinmez (iptal = 1). Kapanış gün başına bir satırdır; yeniden yazımda sürüm artar.
CREATE TABLE IF NOT EXISTS kasa_hareket (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  zaman INTEGER NOT NULL,
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  kaynak TEXT NOT NULL CHECK (kaynak IN ('CARI', 'MASRAF', 'GIRIS')),
  cari_id INTEGER,
  kullanici_id INTEGER,
  iptal INTEGER NOT NULL DEFAULT 0 CHECK (iptal IN (0, 1)),
  surum INTEGER NOT NULL DEFAULT 1,
  op_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS gun_kapanis (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL CHECK (length(gun) = 10),
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  kullanici_id INTEGER,
  zaman INTEGER NOT NULL,
  surum INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (yaghane_id, gun)
);
CREATE INDEX IF NOT EXISTS kasa_gun ON kasa_hareket (yaghane_id, gun);
CREATE INDEX IF NOT EXISTS kasa_yaghane ON kasa_hareket (yaghane_id, id);
CREATE INDEX IF NOT EXISTS kasa_cari ON kasa_hareket (cari_id);

-- Makine ve bakım takibi (goc-bakim.sql, T13): çalışma saati sıkımlardan hesaplanır; yapılan iş, değişen parça,
-- usta adı, tutar ve not tarayıcıda fabrika anahtarıyla şifrelenir (veri_sifreli). Makine adı ve türü düz kalır.
CREATE TABLE IF NOT EXISTS makine (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  ad TEXT NOT NULL CHECK (length(ad) BETWEEN 1 AND 60),
  tur TEXT NOT NULL CHECK (tur IN ('KIRICI', 'MALAKSOR', 'DEKANTOR', 'SEPARATOR', 'KANTAR', 'DIGER')),
  periyot_saat REAL NOT NULL DEFAULT 500 CHECK (periyot_saat > 0 AND periyot_saat <= 100000),
  sayac_baz_saat REAL NOT NULL DEFAULT 0 CHECK (sayac_baz_saat >= 0),
  sayac_baz_zaman INTEGER,
  son_bakim_saat REAL NOT NULL DEFAULT 0 CHECK (son_bakim_saat >= 0),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  surum INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS bakim_kayit (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  makine_id INTEGER NOT NULL,
  tur TEXT NOT NULL CHECK (tur IN ('PERIYODIK', 'ARIZA', 'PARCA')),
  calisma_saati REAL NOT NULL CHECK (calisma_saati >= 0),
  durus_dk INTEGER NOT NULL DEFAULT 0 CHECK (durus_dk >= 0 AND durus_dk <= 100000),
  kasa_op_id TEXT,
  veri_sifreli TEXT NOT NULL CHECK (length(veri_sifreli) <= 2000),
  zaman INTEGER NOT NULL,
  op_id TEXT UNIQUE,
  iptal INTEGER NOT NULL DEFAULT 0 CHECK (iptal IN (0, 1))
);
CREATE INDEX IF NOT EXISTS makine_yaghane ON makine (yaghane_id, aktif, id);
CREATE INDEX IF NOT EXISTS bakim_yaghane ON bakim_kayit (yaghane_id, id);
CREATE INDEX IF NOT EXISTS bakim_makine ON bakim_kayit (yaghane_id, makine_id, id);

-- Çevrimdışı yeni müşteri için önceden ayrılan kod + token (havuzcu cihazı başına, o gün için).
CREATE TABLE IF NOT EXISTS kod_yedegi (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL,
  kod TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  ayrilma INTEGER NOT NULL,
  PRIMARY KEY (yaghane_id, gun, kod)
);

-- Çiftçi bildirim aboneliği (İP9-A-10): "sıram gelince haber ver".
-- KİŞİSEL VERİ YOK: yalnız sıra token'ına bağlanır, isim/telefon ile eşleşmez. endpoint, çiftçinin tarayıcısının
-- push servisindeki adresidir (bir cihaz tanımlayıcısı), görünen ad değil; bildirim metni kişisel veri taşımaz.
-- Şifreli ad ile aynı ömür: 24 saat sonra silinir; sıra bitince/iptal olunca da silinir.
CREATE TABLE IF NOT EXISTS bildirim_abone (
  yaghane_id INTEGER NOT NULL,
  token TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  -- Gönderilen eşiklerin biti: 1 = yaklaştı (2 kala), 2 = sıra sende. Her eşik bir kez gider.
  esik_durumu INTEGER NOT NULL DEFAULT 0,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (token, endpoint)
);

-- Çiftçi anlık bildirimi (İP9-B / Yol B): fabrikacı "Başlat" der demez uygulamaya (kapalıyken de) anında iter.
-- KİŞİSEL VERİ YOK: yalnız sıra token'ına bağlanır; "fcm" cihazın Firebase kayıt anahtarıdır (bir cihaz
-- tanımlayıcısı), isim/telefon değildir. İtilen mesaj kişisel veri taşımaz (yalnız kod + eşik). endpoint/anahtar
-- yerine tek bir fcm dizgesi tutulur. bildirim_abone ile aynı ömür: 24 saat sonra silinir.
CREATE TABLE IF NOT EXISTS fcm_abone (
  yaghane_id INTEGER NOT NULL,
  token TEXT NOT NULL,
  fcm TEXT NOT NULL,
  -- Gönderilen eşiklerin biti: 1 = yaklaştı (2 kala), 2 = sıra sende. Her eşik bir kez gider.
  esik_durumu INTEGER NOT NULL DEFAULT 0,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (token, fcm)
);

-- Tahmin isabeti (isimsiz): çiftçiye söylenen başlama ile gerçek başlama farkı, gün bazında toplanır.
-- Pilotta "tahmin tuttu mu?" sorusunu sayıyla yanıtlar. Kişisel veri yok.
CREATE TABLE IF NOT EXISTS isabet (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL,
  n INTEGER NOT NULL,
  toplam_mutlak_dk REAL NOT NULL,
  toplam_isaretli_dk REAL NOT NULL,
  PRIMARY KEY (yaghane_id, gun)
);

-- Sezon raporu için isimsiz gün toplamları (satırlar 90 gün sonra silinince kalan tek şey).
CREATE TABLE IF NOT EXISTS gun_ozet (
  yaghane_id INTEGER NOT NULL,
  gun TEXT NOT NULL,
  toplam_kg REAL NOT NULL,
  toplam_yag_kg REAL NOT NULL,
  islem_sayisi INTEGER NOT NULL,
  PRIMARY KEY (yaghane_id, gun)
);

-- Oturum: tarayıcıdaki rastgele değerin yalnız SHA-256 özeti.
CREATE TABLE IF NOT EXISTS oturum (
  ozet TEXT PRIMARY KEY,
  kullanici_id INTEGER NOT NULL REFERENCES kullanici(id),
  bitis INTEGER NOT NULL
);

-- Deneme sınırı: anahtar "k:<kullanıcı adı>", "i:<IP özeti>" ya da "b:<IP özeti>"; IP'nin kendisi yok. 1 gün durur.
CREATE TABLE IF NOT EXISTS giris_deneme (
  anahtar TEXT NOT NULL,
  zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS giris_deneme_anahtar ON giris_deneme (anahtar, zaman);

-- Çevrimdışı kuyruktan gelen işlem iki kez uygulanmasın: işlem kimliği ve sonucu 3 gün durur.
CREATE TABLE IF NOT EXISTS islem_kaydi (
  yaghane_id INTEGER NOT NULL,
  op_id TEXT NOT NULL,
  durum INTEGER NOT NULL,
  sonuc TEXT NOT NULL,
  zaman INTEGER NOT NULL,
  PRIMARY KEY (yaghane_id, op_id)
);

-- Bulut kotası için günlük API istek sayısı (UTC günü; kota UTC gece yarısı sıfırlanır).
CREATE TABLE IF NOT EXISTS sayac (
  gun TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);

-- Makine göz paneli ayarı ve aktif sıkım gözü ataması (goc-goz-panel.sql, YD65). Kişisel veri yok.
-- Göz, yalnız bağlı sıra hâlâ 'isleniyor' ve baslama aynıysa dolu sayılır; bitir ve iptalde silme yazılmaz.
CREATE TABLE IF NOT EXISTS goz_ayar (
  yaghane_id INTEGER PRIMARY KEY CHECK (yaghane_id > 0),
  acik INTEGER NOT NULL DEFAULT 0 CHECK (acik IN (0, 1)),
  adet INTEGER NOT NULL DEFAULT 8 CHECK (adet BETWEEN 1 AND 12),
  hedef_kg INTEGER NOT NULL DEFAULT 700 CHECK (hedef_kg BETWEEN 1 AND 100000),
  en_cok_kg INTEGER NOT NULL DEFAULT 1000 CHECK (en_cok_kg BETWEEN 1 AND 100000),
  sure_dk INTEGER NOT NULL DEFAULT 75 CHECK (sure_dk BETWEEN 1 AND 1440),
  CHECK (hedef_kg <= en_cok_kg)
);

CREATE TABLE IF NOT EXISTS sira_goz (
  yaghane_id INTEGER NOT NULL CHECK (yaghane_id > 0),
  goz_no INTEGER NOT NULL CHECK (goz_no BETWEEN 1 AND 12),
  sira_id INTEGER NOT NULL CHECK (sira_id > 0),
  baslama INTEGER NOT NULL CHECK (baslama > 0),
  dolum_ms INTEGER,
  durak_baz_ms INTEGER NOT NULL DEFAULT 0,
  yag_ms INTEGER,
  PRIMARY KEY (yaghane_id, goz_no)
);
CREATE INDEX IF NOT EXISTS sira_goz_sira ON sira_goz (yaghane_id, sira_id);

CREATE TABLE IF NOT EXISTS goz_gecmis (
  id INTEGER PRIMARY KEY,
  yaghane_id INTEGER NOT NULL,
  sira_id INTEGER NOT NULL REFERENCES sira(id) ON DELETE CASCADE,
  baslama INTEGER NOT NULL,
  goz_no INTEGER NOT NULL CHECK (goz_no BETWEEN 1 AND 12),
  dolum_ms INTEGER,
  durak_baz_ms INTEGER NOT NULL,
  kapanis_ms INTEGER NOT NULL,
  bosaltma_geri_ms INTEGER,
  neden TEXT NOT NULL CHECK (neden IN ('bosaldi','bitir','iptal','geri')),
  yag_ms INTEGER
);
CREATE INDEX IF NOT EXISTS goz_gecmis_is ON goz_gecmis(sira_id, yaghane_id, baslama);
CREATE INDEX IF NOT EXISTS goz_gecmis_son ON goz_gecmis(yaghane_id, goz_no, id);
