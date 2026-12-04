# Yağhane mimarisi (sıra, patron, kasa, kantar)

Bu belge yağhane / sıra / patron işlerinin tek kaynağıdır. Faz 1–6 iş emirleri buna göre yazılır ve
uygulanır. Bir karar burada değişmeden kodda değişmez.

Belge Faz 0 iş emriyle (4 Aralık 2026) yazıldı.

## Sabit kararlar

1. 1.6.1 (versionCode 14) `work/ip9b-app-sira` dalındaki 17ceed1 commit'idir; Play durumuna göre
   `v1.6.1` ya da `v1.6.1-aday` etiketiyle işaretlenir.
2. Patron bildirimi Google'dan içeriksiz geçer: yalnız veri taşıyan (data-only) FCM iletisi
   `{tip:"patron_olay"}` gider. Uygulama olayları `/api/yaghane/olaylar` adresinden çeker ve bildirimi
   telefonda kendisi kurar. Bildirim metni Google sunucularından geçmez.
3. Eşzamanlı kasa kaydında son yazan kazanır; ezilen yazım için olay düşülür.
4. Fabrika parolası kurulurken "basılı yedek alın" uyarısı zorunludur; atlanamaz.
5. Play Veri Güvenliği formu, 1.7.0 öncesinde (Faz 6) o günkü güncel politikadan doğrulanır.
6. D1 göçleri yalnız elle tetiklenen GitHub Actions akışıyla (`.github/workflows/sira-goc.yml`)
   yapılır.

## A) Tek çatı

- **Ofis / kantar bilgisayarı** = `sira.zeytindefteri.tr`. Verinin girildiği tek yer burasıdır.
- **Patronun telefonu** = Android "Patron Kokpiti". Görür ve uyarır. Veri girişi yalnız patronun kendi
  masrafı ve acil işlerle sınırlıdır.
- **`web.zeytindefteri.tr`** yalnız Tezgâhçı ürünü olarak kalır. Oradaki yağhane paneli, TV ekranı ve
  `TezgahWebMill` Faz 6'da kalkar. O zamana kadar İş Emri #05 rol kilidi yerinde durur.

## B) Şifreleme sınırı

- İsimsiz operasyon sayıları D1'de düz (şifresiz) kalır: kg, yağ, hak yağı, kilo başı ücret, brüt ve
  dara kg.
- Kasa, cari, masraf, plaka, not ve isimler fabrika anahtarıyla şifreli tutulur:
  - Anahtar türetme: HKDF-SHA256, tuz (salt) `"zeytin-sira"`, her amaç için ayrı `info` değeri.
  - Şifreleme: AES-GCM-256; saklanan biçim IV + şifreli metin.
- Telefon numarası asla sunucuya gitmez.
- Fabrika anahtarı 20 baytlık rastgele bir sırdır. Sunucuda yalnız parmak izi (`anahtar_izi`) durur.
  Yeni cihaza QR kodu ya da fabrika parolasıyla girer.
- Patron telefonu parolayı bir kez yazar. Sır Android Keystore ile sarılıp telefonda saklanır.
  Sunucuda anahtar zarfı **yoktur**; sunucu anahtarı hiçbir biçimde tutmaz.

## C) Patron rolü

- `kullanici.rol` sütunundaki CHECK (`'ofis'`, `'havuzcu'`) SQLite'ta sonradan değiştirilemez.
  Bu yüzden yeni rol açılmaz.
- Yerine `kullanici.patron INTEGER DEFAULT 0` eklenir. Patron, bu işareti taşıyan ofis kullanıcısıdır.
- Giriş cevabına `patron: true` eklenir. Oturum mevcut çerezle (`zs_oturum`) sürer.

## D) D1 ekleri

Her ek ayrı bir `goc-*.sql` dosyasıdır. Göç uygulanmamışsa ilgili uç 503 `GOC_GEREKLI` döner; geri
kalan sistem çalışmaya devam eder.

### goc-patron.sql

- `kullanici.patron`
- `yaghane.hat_esik_dk` (varsayılan 60)
- `yaghane.kantar_acik` (varsayılan 0)
- `yaghane.kasa_acik` (varsayılan 0)
- `patron_cihaz(kullanici_id, fcm, gece DEFAULT 1, olusturma, PRIMARY KEY(kullanici_id, fcm))`

### goc-olay.sql

- `olay(id, yaghane_id, zaman, kod, sira_id, kasa_id, kullanici_id, eski REAL, yeni REAL)`
- `kod` değerleri: `IPTAL`, `KILO_DEGISTI`, `TARIFE_ALTI`, `KASA_SILINDI`, `HAT_DURDU`, `RANDIMAN`.
- Sunucunun kendisi yazar: `IPTAL`, `KILO_DEGISTI`, `KASA_SILINDI`, `HAT_DURDU`, `RANDIMAN`.
- İstemci yalnız `TARIFE_ALTI` gönderir: kod + `sira_id`. Tutar gönderilmez.

### goc-kasa.sql

- `kasa(id, yaghane_id, gun, zaman, sira_id, kullanici_id, surum, silindi DEFAULT 0, veri_sifreli)`;
  `veri_sifreli` en çok 2000 karakter.
- Şifreli JSON içeriği: tür, kanal (nakit / IBAN / POS), tutar, litre, cari adı, not.
- Silme yumuşaktır (`silindi = 1`). Ofis silerse `KASA_SILINDI` olayı düşer.
- Kalıcı silme yalnız patronun yetkisindedir.

### goc-kantar.sql

- `kantar(id, yaghane_id, gun, plaka_sifreli, brut_kg, son_kg, durum, olusturma, surum)`
- `sira.kantar_id`, `sira.brut_kg`, `sira.dara_kg`

## E) API

Bütün uçlar çerez oturumuyla çalışır.

- `GET /api/yaghane/kokpit?gun=` — patron; düz özet + sıra + okunmamış olay sayısı.
- `GET /api/yaghane/kasa?sonra=<surum>` — sürüme göre eşitleme.
- `POST /api/yaghane/kasa`, `PUT /api/yaghane/kasa/:id`, `DELETE /api/yaghane/kasa/:id` — `op_id` ile
  tekrar koruması.
- `GET /api/yaghane/olaylar?sonra=` ve `POST /api/yaghane/olaylar/okundu`.
- `POST /api/yaghane/olay` — ofis; yalnız `TARIFE_ALTI`.
- `POST /api/yaghane/patron/cihaz`, `DELETE /api/yaghane/patron/cihaz` — FCM jetonu + gece ayarı.
- `POST /api/yaghane/kantar`, `POST /api/yaghane/kantar/:id/parca` — yalnız `kantar_acik` ise.

Bildirim ve zamanlama kuralları:

- Patron bildirimi data-only `{tip:"patron_olay"}` iletisidir.
- Gece (22:00–05:00) bildirim yalnız patrona ve yalnız `patron_cihaz.gece = 1` ise gider.
- Çiftçi bildirim kuralı aynen kalır (gece bildirim yok).
- `HAT_DURDU` için Worker cron'u `*/10` olur. Bu `wrangler.toml` değişikliğidir; dağıtımı kullanıcı yapar.
- `RANDIMAN`: yağ yazılınca randıman son 7 günün ortalamasıyla karşılaştırılır.

## F) Sezon kuralı

- Ofis ve havuzcu ekranları varsayılan olarak hiç değişmez.
- Tahsilat (`kasa_acik`) ile brüt / ara / dara tartımı (`kantar_acik`) ayarla açılır; ikisi de
  varsayılan olarak kapalıdır.

## G) Android

- **Korunur:** `YaghaneUi`, 4 ekranın tasarımı (veri kaynağı sıra API'si olur),
  `YaghaneFinance.cashbox()` / `cari()` saf hesapları, `UserRole.MILL`, CI.
- **Dönüşür:** `YaghaneQueue` → kokpit önbelleği. Son cevap SQLite'ta tutulur; çevrimdışıyken gösterilir.
- **Kalkar (Faz 6):** `TezgahWebMill`, `YaghaneWebBridge`, `web/tezgah` yağhane paneli ve TV.
  `web/tezgah/js/scale-serial.js` sıra paneline taşınır.
- Şifreleme Java'da yazılır. JS ile aynı sonucu verdiği ortak test vektörleriyle sınanır.

## H) Dal düzeni

- `main` geliştirme hattıdır.
- Her iş emri `main`'den kısa bir `work/*` dalı açar.
- Yayın dalları yalnız `main`'den ileri sarılır (fast-forward); ileri sarmayı kullanıcı yapar:
  - `work/ip9-sira-web` → sira.zeytindefteri.tr
  - `work/web-baglanti` → web.zeytindefteri.tr
  - `work/site` → site
- Yayınlanan Play sürümleri etiketle işaretlenir.

## I) Fazlar

- **Faz 0:** Hizalama (dal birleştirme, bu belge, CI, göç akışı).
- **Faz 1:** Sunucu patron temeli: `goc-patron`, `goc-olay`, `/kokpit`, sunucunun yazdığı `IPTAL` ve
  `KILO_DEGISTI` olayları, ofis kullanıcı formunda patron seçeneği.
- **Faz 2:** Android Kokpit v1, salt okunur: giriş, fabrika parolası + yedek uyarısı, Keystore, kokpit,
  çevrimdışı önbellek. "Kantar Tartımı & Sıra Başlat" ve "Bilgisayara bağlan" kalkar.
- **Faz 3:** Patron bildirimleri: `patron_cihaz`, data-only FCM, `HAT_DURDU`, `RANDIMAN`, gece ayarı.
- **Faz 4:** Şifreli kasa / cari: `goc-kasa`, eşitleme, ofiste isteğe bağlı Tahsilat, `TARIFE_ALTI`,
  kokpitte Kasa / Cari / Defter. Yayından önce sitedeki yasal metin güncellenir.
- **Faz 5:** İsteğe bağlı kantar: `goc-kantar`, brüt / ara / dara, şifreli plaka, `scale-serial`.
- **Faz 6:** Temizlik + yasal metin 2.9 + Play Veri Güvenliği doğrulaması + 1.7.0.
