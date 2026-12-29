# Yağhane mimarisi (sıra, patron, kasa, kantar)

Bu belge yağhane / sıra / patron işlerinin tek kaynağıdır. Faz 1–6 iş emirleri buna göre yazılır ve
uygulanır. Bir karar burada değişmeden kodda değişmez.

Belge Faz 0 iş emriyle (4 Aralık 2026) yazıldı.

## Sabit kararlar

1. 1.6.1 (versionCode 14) `work/ip9b-app-sira` dalındaki 17ceed1 commit'idir; Play durumuna göre
   `v1.6.1` ya da `v1.6.1-aday` etiketiyle işaretlenir.
2. Patron bildirimi Google'dan içeriksiz geçer: yalnız veri taşıyan (data-only) FCM iletisi
   `{type:"patron_olay"}` gider (anahtar adı uygulamadaki öteki FCM dallarıyla aynı: `type`). Uygulama olayları `/api/yaghane/olaylar` adresinden çeker ve bildirimi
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
  - **İstisna (T11):** Otomatik SMS ayarı açık (`sms_acik = 1`) fabrikada, üretici açıkça SMS onayı verdiyse numara tarayıcıda fabrika veri anahtarıyla şifreli (`sms_kuyruk`, AAD `op_id`) ve geçici olarak kuyruğa alınır; ofis köprüsü üzerinden gönderim anında Worker belleğinden geçer (D1'e/loga yazılmaz; `SMS_KOPRU_URL` tanımlıysa Worker düz numara da görmez) ve gönderilince/iptalde/teslimde derhal `NULL` yapılır.
  - **İstisna (YD2 / Karar A1):** üretici kartı telefonu yalnız çiftçinin açık onayıyla ("Çiftçi telefonunun kaydedilmesini kabul etti" kutusu), üretici kartının fabrika veri anahtarıyla şifreli nesnesi içinde (`{…, tel, tel_onay}`) saklanır. Onaysızken numara hiçbir ağ isteğine, şifreli dahil, girmez. Başka hiçbir yerde (D1 düz alan, log, URL, arama parametresi) telefon yoktur. Ayrıntı: aşağıda "Üretici telefonu (YD2)".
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
- `yaghane.hat_esik_dk` (varsayılan NULL = hat uyarısı kapalı; Faz 3'te kesinleşti, aşağıya bkz.)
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
  Olay satırı sıranın adını yalnız şifreli hâliyle (`ad_sifreli`, sıra tablosundan) taşır; olay tablosuna ad
  yazılmaz. Patron telefonu adı fabrika anahtarıyla çözer (Uyarılar ve bildirim metni); kilit ekranında ad görünmez.
- `POST /api/yaghane/olay` — ofis; yalnız `TARIFE_ALTI`.
- `POST /api/yaghane/patron/cihaz`, `DELETE /api/yaghane/patron/cihaz` — FCM jetonu + gece ayarı.
- `POST /api/yaghane/patron/ayar` — patron; `{hat_esik_dk: null | 15..600}`. Ofis ekranında bu ayar yoktur.
- `POST /api/yaghane/kantar`, `POST /api/yaghane/kantar/:id/parca` — yalnız `kantar_acik` ise.

Bildirim ve zamanlama kuralları:

- Patron bildirimi data-only `{type:"patron_olay"}` iletisidir.
- Gece (22:00–05:00) bildirim yalnız patrona ve yalnız `patron_cihaz.gece = 1` ise gider.
- Çiftçi bildirim kuralı aynen kalır (gece bildirim yok).
- `HAT_DURDU` için Worker cron'u `*/10` olur. Bu `wrangler.toml` değişikliğidir; dağıtımı kullanıcı yapar.
- `RANDIMAN`: yağ yazılınca randıman son 7 günün ortalamasıyla karşılaştırılır.

### Faz 3 uygulama kararları (4 Aralık 2026)

- **FCM iletisi:** yalnız `data: {type: "patron_olay"}`, `notification` bloğu yok (`veriYalniz`), yüksek öncelik,
  TTL 3 saat. İsim, kg, litre, sıra no, fabrika adı ve olay kodu gitmez. Kod: `src/patron_bildirim.mjs`
  (`patronIletisi`, `patronItele`). Telefon `/api/yaghane/olaylar?sonra=<son bildirilen>` ile çeker ve tek bildirim
  kurar (görünürlük PRIVATE; kilit ekranında yalnız "Yağhane: yeni uyarı").
- **İtme sırası:** olay kaydı başarılıysa itilir (IPTAL, KILO_DEGISTI, RANDIMAN, HAT_DURDU). İtme `waitUntil` ile
  cevabı bekletmez; hata yutulur, `UNREGISTERED`/404 dönen jeton `patron_cihaz`'dan silinir.
- **Gece:** 22:00–05:00 (Türkiye saati, `zaman.mjs` → `geceMi`). Gece yalnız `gece = 1` cihaza gider; olay yine
  yazılır. Çiftçi akışı (`fcm_abone`) değişmedi.
- **Cihaz kaydı:** kullanıcı başına en çok 5 cihaz (fazlası en eskiden silinir). Aynı jeton başka patron hesabına
  kaydedilirse eski hesaptan kalkar. FCM kapalıysa `503 FCM_KAPALI`; göç yoksa `503 GOC_GEREKLI`.
  Kokpitte `bildirim: {cihaz_kayitli, gece}` (kullanıcı başına; `gece` en son kaydedilen cihazınki).
- **Hat eşiği:** `NULL` = hat uyarısı kapalı (varsayılan). Kokpit `ayar.hat_esik_dk` alanı NULL'da `null` döner
  (Faz 1'deki "boşsa 60" kaldırıldı). Telefondaki seçenekler: Kapalı / 30 / 60 / 90 / 120 dk; sunucu 15–600 kabul eder.
- **RANDIMAN:** randıman = zeytin kg ÷ yağ (kg/lt; büyük değer kötü). Ortalama: aynı fabrikanın `bitis`'i son 7
  günde olan, yağı yazılmış ÖTEKİ `sira` satırlarının Σkg ÷ Σyağ değeri (kokpit özetindeki tartılı hesap).
  `gun_ozet` kullanılmaz: o tablo yalnız 90 günü dolan günler için yazılır. Örnek < 5 ise karşılaştırma yok. Eşik
  `RANDIMAN_ESIK = 1.2` (tek yerde): sıranın değeri ≥ ortalama × 1,20 (iki ondalığa yuvarlanmış) ise olay; `eski` =
  ortalama, `yeni` = sıranın değeri. İlk yazımda ve düzeltmede denetlenir; aynı sıra için ikinci RANDIMAN yazılmaz.
- **HAT_DURDU:** hat eşiği açık fabrikada; aktif (sırada/işleniyor) satır var, duraklama yok ve son hareket eşikten
  eskiyse. Son hareket = en son `baslama`/`bitis` ile en eski aktif satırın `gelis`'inden yenisi (yağ yazma anı ayrı
  tutulmadığı için girmez). `eski` = duruş dakikası, `sira_id` = en eski aktif satır. Aynı duruş için tek olay
  (son HAT_DURDU kaydı hareketten yeniyse yazılmaz); yeni tablo yok.
- **Cron ayrımı:** `wrangler.toml` → `crons = ["17 * * * *", "*/10 * * * *"]`. `"17 * * * *"` yalnız temizlik
  (saatlik, bugünkü gibi), `"*/10 * * * *"` yalnız hat denetimi (`worker.js` → `zamanli`).
- **Android:** Daha Fazla → Bildirimler (aç/kapat, gece varsayılan açık, hat eşiği). Kayıt girişten sonra, kokpit
  açılışında ve `cihaz_kayitli = false` iken (en çok 10 dakikada bir); 503 `FCM_KAPALI` ve 404 sessiz geçilir.
  Çıkışta önce `DELETE /patron/cihaz` (başarısızsa da çıkış sürer). Bildirilen son olay kimliği `patron_onbellek`'te.

## F) Sezon kuralı

- Ofis ve havuzcu ekranları varsayılan olarak hiç değişmez.
- Tahsilat (`kasa_acik`) ile brüt / ara / dara tartımı (`kantar_acik`) ayarla açılır; ikisi de
  varsayılan olarak kapalıdır.

## G) Android

- **Korunur:** `YaghaneUi`, 4 ekranın tasarımı (veri kaynağı sıra API'si olur),
  `YaghaneFinance.cashbox()` / `cari()` saf hesapları, `UserRole.MILL`, CI.
- **Dönüşür:** `YaghaneQueue` → kokpit önbelleği. Son cevap çevrimdışıyken gösterilir. Faz 2'de önbellek
  SQLite yerine SharedPreferences'ta (`patron_onbellek`, ham JSON, isimler şifreli; Google yedeğine ve cihaz
  aktarımına girmez) tutuldu; `YaghaneQueue` sınıfı Faz 6'ya kadar dokunulmadan durur.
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

## J) Yol haritası T1–T10

Bu bölüm T1 iş emriyle (5 Aralık 2026) eklendi. Faz 0–3 tamamlandı; eski **Faz 4** (kasa / cari) T3 ve T4'e,
**Faz 5** (kantar) T8'e, **Faz 6** (temizlik, yasal metin 2.9, Play Veri Güvenliği, 1.7.0) T10'a alındı. Bundan
sonraki iş emirleri T numarasıyla yazılır. Yukarıdaki sabit kararlar (A–H) aynen geçerlidir; her göç ayrı
`goc-*.sql` dosyasıdır ve uygulanmamışsa ilgili uç 503 `GOC_GEREKLI` döner.

- **T1 — Panel iskeleti:** ofis panelini solda sabit menülü, sayfalara bölünmüş düzene geçirmek; işlevler aynı,
  yeni görünüm isteğe bağlı (varsayılan eski). Göç yok.
  Uygulama: `web/sira/yaghane/js/gorunum.js` (seçim: `?gorunum=yeni|eski` > localStorage `zd_gorunum` > eski;
  T2'den beri `zd_` önekli: kişisel veri değil, çıkışta silinmez; T1'deki `zs_gorunum` bir kez aktarılır), `js/panel-menu.js` (tek menü dizisi; öğe `kosul` ile bir ayara
  bağlanır, ayar kapalıysa görünmez), `js/panel.js` (mevcut bölümleri aynı id'lerle sayfa kaplarına taşır, hash
  yönlendirmesi, F2 ve `/` kısayolları), `panel.css` (yalnız `html.yeni-panel` altında). Rozetler `/api/yaghane/gun`
  cevabından gelir; ek istek yoktur.
- **T2 — Gösterge paneli:** yeni panelde günün tek bakışlık özeti (sıra, işlenen, yağ, randıman, uyarılar). Göç yok.
  Uygulama: yeni görünümün açılış sayfası `#ozet` (eski adresler `#sira`, `#yeni` aynen çalışır). Hesaplar saf
  `js/ozet.js`'te (ortak.js yardımcılarıyla; kopya hesap yok), çizim `js/gosterge.js`'te. Kartlar `/api/yaghane/gun`
  cevabından; "Son 7 gün" grafiği Kayıtlar'ın `/api/yaghane/rapor` ucundan sayfa açılırken ve günde bir kez (bugünün
  çubuğu canlı gün verisinden). Dikkat kartı yalnız gösterir, ayarı değiştirmez. Sunucu değişikliği yok.
- **T3 — Teslim, tahsilat, cari** (`goc-cari`): teslimde isteğe bağlı tahsilat ve müşteri cari hesabı; şifreli.
  T3a uygulama kararları (5 Aralık 2026; sunucu + web, Android T3b'de):
  - **Göçler:**
    - `goc-olay-kod.sql`: olay tablosu yeniden kurulur. `kod` listesine `CARI_DUZELTME`, `KASA_EZILDI`,
      `KAPANIS_DEGISTI`, `STOK_UYARI`, `TARTIM_DEGISTI` eklenir. Kimlikler korunur; IF NOT EXISTS ile korunmaz,
      dosyanın başında uyarı var.
    - `goc-cari.sql`: `uretici`, `cari_hareket`, `sira.uretici_id`, `yaghane.teneke16_kurus`, `yaghane.bidon5_kurus`.
      Yabancı anahtar yok, çünkü sıra 90 günde silinir.
    - Sıra: önce `goc-olay-kod`, sonra `goc-cari`.
  - **Şifreleme:**
    - Veri anahtarı = HKDF(sır, `"zeytin-sira"`, `"zeytin-sira/veri/" + kısa ad`). Ad anahtarından ayrıdır.
    - AAD = `"zeytin-sira-veri|kısa ad|tablo|op_id"`; biçim `"1." + b64u(iv || şifreli)`; içerik JSON, para kuruş
      tamsayı.
    - Sunucu bakiye hesaplamaz. Ortak vektörler: `tests/sira_web/veri-vektorleri.json`.
  - **Uçlar:**
    - `GET/POST /api/yaghane/uretici`, `PUT /api/yaghane/uretici/:id` (not ve ad; son yazan kazanır).
    - `GET/POST /api/yaghane/cari`.
    - Teslim ucu gövdeli çağrılırsa tek `db.batch` içinde teslim, üretici, cari satırları ve gerekirse `TARIFE_ALTI`
      yazılır. Gövdesiz çağrı bugünkü gibi çalışır.
    - Yazma yalnız ofis ve `kasa_acik = 1` iken; patron okur; havuzcu 403.
    - Teslim ve cari uçlarında gövde sınırı 16 KB.
  - **§D/§E değişikliği:** `TARIFE_ALTI`'yi artık **sunucu** yazar. İstemci düz kilo başı uygulanan ücreti
    gönderir; sunucu bunu sıkımda dondurulan fiyatla (yoksa bugünkü tarifeyle) iki ondalıkta karşılaştırır.
    `eski` = tarife TL/kg, `yeni` = uygulanan TL/kg; tutar yoktur. Sıra başına bir olay yazılır. İstemcinin
    "tarife altı" beyanı kabul edilmez; `POST /api/yaghane/olay` ucu açılmadı.
  - **Düzeltme:** ters kayıt (`ters_id` UNIQUE) yazılır ve aynı batch'te `CARI_DUZELTME` olayı düşer (tutarsız),
    ardından patrona içeriksiz itme gider.
  - **Teslimi geri alma (30 dk):** o teslimin satırları (`sira_id` + `zaman = teslim`) aynı batch'te
    `silindi = 1` olur; olay yazılmaz. Satırı düzeltilmiş bir teslim geri alınamaz.
  - **Web:** yalnız yeni görünüm ve `kasa_acik` iken. Ekranlar `js/kasa.js`'te, hesaplar `js/cari.js`'te, menü
    koşulu `panel-menu.js`'te. Kokpit değişmedi (T3b dolduracak). Yasal metin taslağı: `docs/yasal-taslak-t3.md`.
- **T4 — Kasa, masraf, gün sonu** (`goc-kasa`): şifreli kasa defteri, masraf, gün sonu kapanışı, `TARIFE_ALTI`.
  T4a uygulama kararları (5 Aralık 2026; sunucu + web, Android T4b'de). **§D'deki `goc-kasa.sql` / `kasa` tablosu ve
  §E'deki `PUT`/`DELETE /kasa/:id` tanımlarının yerine bunlar geçer** (kullanıcı onayı):
  - **Göç:** `goc-kasa.sql` (`goc-cari`'den sonra; yalnız ekleme, IF NOT EXISTS):
    - `kasa_hareket(id, yaghane_id, zaman, gun, veri_sifreli, kaynak CARI|MASRAF|GIRIS, cari_id, kullanici_id,
      iptal, surum, op_id UNIQUE)`; `gun` = kasa günü (YYYY-AA-GG, yağhane günüyle aynı: `gun_baslangic`, Türkiye saati).
    - `gun_kapanis(yaghane_id, gun, veri_sifreli, kullanici_id, zaman, surum, PK (yaghane_id, gun))`.
    - Olay tablosu değişmez (`KASA_SILINDI`, `KASA_EZILDI`, `KAPANIS_DEGISTI` `goc-olay-kod`'da izinli).
  - **Şifreli içerik** (anahtar ve AAD T3a ile aynı; tablo adı `kasa_hareket` / `gun_kapanis`, kapanışta
    op_id = `"kapanis|" + gün`): kasa satırı `{yon G|C, kategori, tutar_kurus, sekil nakit|kart|havale, aciklama,
    iptal_sebep?}`; kapanış `{devir_kurus, nakit_giris_kurus, nakit_cikis_kurus, beklenen_kurus, sayilan_kurus,
    kart_kurus, havale_kurus, fark_kurus, not, acilis}`. Sunucu toplam, devir ya da fark hesaplamaz.
  - **Bilinçli sızıntı:** `kaynak` ve `cari_id` düzdür; sunucu hangi cari satırının nakit/kart/havale ile ödenmiş
    tahsilat olduğunu görür (tutarı ve ödeme şeklini görmez). İstemci her cari satırında düz `tahsilat` işaretini
    gönderir; sunucu "her tahsilata tam bir kasa satırı" sayısını buna göre denetler (eksik/fazla → 400, hiçbir şey
    yazılmaz).
  - **Cari bağı:** teslim batch'inde ve `POST /cari`'de kasa satırı cari satırıyla aynı `db.batch`'te yazılır
    (`kaynak = 'CARI'`, `cari_id` = cari satırı). Veresiye kasaya yazılmaz. Kasaya yazılmış bir tahsilatın ters kaydı
    karşı kasa satırı (yön C) ister. 30 dk içindeki teslim geri alma o teslimin kasa satırlarını `iptal = 1` yapar
    (olay yok). Göç yoksa kasa alanları yok sayılır (T3a aynen). **Göç varken kasa alanı hiç gelmezse** (eski sayfa)
    409 `ISTEMCI_ESKI`; hiçbir şey yazılmaz.
  - **Uçlar:** `GET /kasa?gun=|?sonra=&limit=`, `POST /kasa` (yalnız MASRAF/GIRIS), `POST /kasa/:id/duzelt`
    (son yazan kazanır; sürüm eskiyse `KASA_EZILDI`, eski = istemcinin sürümü, yeni = yeni sürüm),
    `POST /kasa/:id/iptal` (yumuşak; `KASA_SILINDI`), CARI satırında ikisi de 409 `CARI_SATIRI`;
    `GET /gun-kapanis?gun=|?son=N[&once=]`, `POST /gun-kapanis` (gün başına bir satır; gelecek gün 400; kapanmış güne
    sürümsüz yazım 409 `KAPANIS_VAR`, sürümlü yazım `KAPANIS_DEGISTI`, eski = gün sayısı 20261205, yeni = sürüm).
    Olaydan sonra patrona içeriksiz itme. Ofis yazar (patron da ofis kullanıcısıdır), havuzcu 403, göç yoksa 503.
  - `/gun` → `ayar.kasa_gunu` (sunucu saatine göre bugünkü kasa günü; göç yoksa `null`, menü kasa sayfalarını
    göstermez). `/olaylar` cevabının alanları değişmedi (`kasa_id` T4b'de eklenebilir).
  - **Kalıcı silme** (§D: yalnız patron) T4a'da yok; sonraki bir iş emrine bırakıldı.
- **T5 — Yağ deposu, ambalaj ve pirina** (`goc-stok`): tank / depo yağı, ambalaj ve pirina stoku.
- **T6 — Yağ alım-satım** (`goc-ticaret`): fabrikanın yağ alışı ve satışı.
- **T7 — Personel** (`goc-personel`): personel, vardiya ve ödemeler.
- **T8 — Kantar** (`goc-kantar`): isteğe bağlı brüt / ara / dara tartımı, şifreli plaka, `scale-serial` (eski Faz 5).
- **T9 — Raporlar:** sezon ve dönem raporları, dışa aktarım.
- **T10 — Kapanış:** temizlik (`TezgahWebMill`, `YaghaneWebBridge`, web/tezgah yağhane paneli ve TV), yasal metin 2.9,
  Play Veri Güvenliği doğrulaması ve 1.7.0 (eski Faz 6).

## K) Ek fazlar T11–T15

T1–T10 yol haritasına ek olarak planlanan sahaya ve işletme sürekliliğine dönük ek fazlar (T15 iş emriyle eklendi;
yukarıdaki A–H sabit kararları ve sıfır-bilgi ilkeleri aynen geçerlidir):

- **T11 — Otomatik SMS** (`goc-sms`): SMS açık fabrikada sırası yaklaşan / hazır olan çiftçiye otomatik bildirim; telefon numarası yalnız fabrika anahtarıyla şifreli ve geçici olarak geçer, SMS gidince silinir.
  - **Göç (`goc-sms.sql`):** `goc-olay-kod`'dan sonra uygulanır (aksi hâlde sonra gelen `goc-olay-kod` `SMS_DURDU` satırları yüzünden durur; veri kaybı yok). `yaghane`'ye `sms_acik` (0/1, varsayılan 0), `sms_esik_kisi` (1–10, varsayılan 2), `sms_saglayici`, `sms_gunluk_limit` (varsayılan 200), `sms_durdu_zaman` ekler; `sms_kuyruk` kurar (`tetik_zaman` dahil); `olay.kod` CHECK listesine `SMS_DURDU` eklenerek satır sayısı bekçisiyle yeniden kurulur (`schema.sql` değişmez; yeni kurulumda `schema.sql` ardından `goc-sms.sql` uygulanır).
  - **Şifreleme ve AAD:** T3a veri anahtarı (`zeytin-sira/veri/<kısa ad>`), tablo `"sms_kuyruk"`, `op_id = "sms:" + yaghane_id + ":" + sira_id + ":" + TUR`, düz içerik `{tel}`. `sms_acik = 0` iken numara şifrelenmez ve sunucuya gönderilmez.
  - **Köprü ve gönderim (K1-A + opsiyonel `SMS_KOPRU_URL`):** Varsayılan modda açık ofis sekmesi (yeni görünüm, anahtar varken) `/gun` yoklamasında tetiklenmiş satırları `/api/yaghane/sms/bekleyen` ile çeker, tarayıcıda çözer ve `/api/yaghane/sms/gonder` ile Worker'a iletir; Worker atomik kilitle (`gonderim_zaman IS NULL`) tek kez sağlayıcıya (`netgsm` / `mutlucell` / `webhook`) yollar ve 2xx yanıtında `tel_sifreli = NULL` yapar. `SMS_KOPRU_URL` tanımlıysa Worker şifreli paketi doğrudan köprüye iletebilir (Worker düz numara görmez).
  - **Uçlar ve kapsam:** `GET /api/yaghane/sms`, `PUT /api/yaghane/sms/ayar`, `POST /api/yaghane/sms/kayit`, `GET /api/yaghane/sms/bekleyen`, `POST /api/yaghane/sms/gonder`, `POST /api/yaghane/sms/temizle` (ofis; havuzcu 403; göç yoksa 503 `GOC_GEREKLI`). Yalnız ofis yeni görünüm (`#ayarlar` kartı, izin kutusu, Dikkat uyarısı); havuzcu ve eski görünüm değişmez.
  - **Tetikleyici ve tek-gönderim:** `durumIslemi` sonrasında `SIRA_YAKLASTI` ve `SIKIM_BITTI` `tetik_zaman` ile bir kez açılır; `RANDEVU_HATIRLATMA` şimdilik yalnız şablon önizlemesindedir. İptal, teslim, kapatma ve "Bekleyen numaraları hemen temizle" bekleyenleri derhal `IPTAL` + `NULL` yapar; `*/10` cron gönderim yapmaz, yalnız 24 saat aşan numaraları temizler ve 5 dk asılı kilitleri `BELIRSIZ` + `NULL` kapatır (belirsiz cevap yeniden denenmez). Sağlayıcı hatasında / limit aşımında `sms_durdu_zaman` dolar, günde en fazla bir `SMS_DURDU` olayı yazılır ve patrona içeriksiz FCM gider.
- **T12 — Numune ve teklif** (`goc-numune`): zeytin numunesi kaydı, analiz sonucu ve üreticiye fiyat teklifi akışı (şifreli fiyat ve notlar).
- **T13 — Makine bakım** (`goc-bakim`): hat / dekantör / malaksör bakım ve arıza günlüğü, periyodik bakım uyarıları.
- **T14 — Sezon devri ve kıyas** (göç yok): sezon açılış / kapanış devri ve mevcut sezon kayıtlarından dönemler arası verim / randıman kıyası.
- **T15 — Tablet saha modu** (göç yok): ofis panelinde dokunmatik saha modu (yalnız yeni görünümde, varsayılan kapalı; `zd_saha_modu` ve `?saha=1|0`; büyük düğmeler ≥ 52 px, kaydırmasız hızlı kartlar, mevcut `kuyruk.js` deseniyle çevrimdışı ofis kuyruğu ve bağlantı durumu rozeti).

### Yönetim yetkisi (YD1)

- **Göç (`goc-yetki.sql`):** `yaghane.yonetim_patron` (0/1, varsayılan 0). 0 = ofis de yönetebilir (bugünkü davranış),
  1 = yönetim işleri yalnız patronda. Göç yoksa her şey 0 sayılır; yalnız `yonetim_patron` yazımı 503 `GOC_GEREKLI`.
- **Kural (`src/yetki.mjs` → `yonetimGerekli`):** 1 iken patron olmayan oturum 403 `PATRON_GEREKLI` alır:
  `POST /kullanicilar`, `PUT /kullanicilar/:id/sifre` (yalnız başkasının; kendi şifresi her zaman serbest),
  `DELETE /kullanicilar/:id`, `PUT /anahtar`, `PUT /sms/ayar`, `POST /sms/temizle`, `POST /bakim/makine`,
  `PUT /bakim/makine/:id`.
- **`PUT /ayar` alan bazında süzülür:** kısıtlı alanlar `kapasite_kg_saat`, `gun_baslangic`, `yag_birimi`, `hak_orani`,
  `ucret_kg`, `kasa_acik`, `teneke16_kurus`, `bidon5_kurus`, `kantar_acik`, `bakim_acik`. Değeri kayıttakiyle aynı olan
  alan (sayı/metin, null/boş farkı normalleştirilerek) değişiklik sayılmaz; gerçekten değişen kısıtlı alan varsa hiçbir
  yazım yapılmadan 403 döner (`alanlar` listesiyle).
- **`yonetim_patron`'u yalnız patron yazar** (`PUT /ayar`). Yağhanede patron yoksa 1 yapılamaz: 409 `PATRON_YOK`
  (kilitlenme olmaz; son patron kendini zaten silemez).
- **Etkilenmeyenler:** bütün okuma uçları ve günlük iş — sıra işlemleri, yeni müşteri, yedek kod, duraklatma/devam,
  teslim, tahsilat, cari, kasa, masraf, gün sonu, üretici kartı, stok, kantar tartımı, bakım kaydı ve sayaç düzeltme,
  SMS kaydı/gönderimi, patron uçları.
- **Web (`js/yetki.js`):** Ayarlar'da "Yönetim yetkisi" kartı (patron düzenler, ofiste salt okunur; eski görünümde
  yalnız patrona ya da kısıt açıkken görünür). Kısıt açıkken kısıtlı ekranların düğmeleri gizlenmez, pasif olur ve
  "Bu ayarı yalnız patron değiştirebilir." yazar; menü öğeleri, kendi şifresi ve anahtarı bu tarayıcıya yükleme açık kalır.
  `/gun` cevabında `yetki: {goc, yonetim_patron, ben_patron}` (kişisel veri yok).

### Yeni panel düzeni (v6) — para ve stok (YD6)

- **Kapsam:** yalnız yeni görünüm (`html.yeni-panel`); eski görünüm ve havuzcu aynı. Göç, sunucu ucu ve iş kuralı yok.
- **Bağlanma:** `js/v6Para.js` (gün sonu, kasa), `js/v6Stok.js` (yağ deposu, teneke-bidon, pirina), `js/v6Rapor.js` sayfa kabını
  MutationObserver ile (yalnız `childList`) izler; kap yeniden çizilince yalnız `data-v6` işaretli yeni kartlar eklenir, kaba sınıf
  konur. Mevcut form, input, düğme ve tablolar taşınmaz/değişmez/kopyalanmaz; iki sütun CSS grid ile. Saf hesaplar `js/v6ParaHesap.js`.
- **Gün sonu:** eski kantar uyarı kartı yalnız şeridin kantar öğesi çizildiyse (`.v6-serit-kantar`) gizlenir.
- **Kasa:** `KASA_FILTRELERI.banka` (havale + kart) yalnız eklendi; düğmesi yalnız v6'da görünür.
- **Raporlar:** sekmeler yalnız ekranda (`@media screen`); CSV, A4 ve Gün sonu raporu veriden üretilir, sekmeden etkilenmez.
- **Veri yok → "—":** gün sonu "bugün cariye yazılan" ve ambalaj tutarı, ambalaj maliyet değeri, pirina sahadaki stok ve satış geliri
  (sevkiyat kaydı yok), raporda köy dağılımı. Pirina oranı = kg pirina / kg zeytin (ton × 1000 / kg).

### Üretici telefonu (YD2)

- **Karar A1:** numara yalnız onay kutusu işaretliyken üretici kartının şifreli veri nesnesine yazılır: `tel` = "90" + 10 hane
  (`telefon.js telefonDuzelt` biçimi), `tel_onay` = onay zamanı (ms). Sunucu ne numarayı ne onayın varlığını düz görür. Şema, göç ve
  sunucu kodu değişmedi (mevcut `PUT /api/yaghane/uretici/:id`). Kutu işaretsizken numara kaydedilmez ve hiçbir istek gitmez;
  kartı olmayan günlük müşterinin numarası bugünkü gibi yalnız cihazda (`TelefonDefteri`, o gün) kalır.
- **Görünüm:** rehberde, cari listesinde ve kartta yalnız maske ("0532 *** ** 45"). Tam numara DOM'a yazılmaz; yalnız "Ara"
  (`tel:`) ve "SMS" (`sms:`) tıklandığı an adrese verilir. Telefonla arama (≥ 3 hane; 0…, 90…, +90 … ve boşluklu biçimler) yalnız
  tarayıcıda, çözülmüş veride yapılır; sunucuya numara ya da parçası gitmez.
- **Silme (Karar B1):** "Telefonu sil" `tel` ve `tel_onay`'ı çıkarır ve aynı `op_id` ile, yeni rastgele IV'yle yeniden şifreler
  (AAD satırın sabit op_id'sine bağlı; iş emrindeki "yeni op_id" sunucu değişikliği isteyeceği için uygulanmadı). Satır yerinde
  güncellenir (UPDATE). Denetim (YD2): üretici verisinin kopyası olay, `islem_kaydi`, `sms_kuyruk` ya da başka bir tabloda tutulmaz,
  log kapalı (`observability.enabled = false`). Cloudflare D1 zaman yolculuğu (Time Travel) yedekleri en çok 30 gün durur.
  Ayarlar'da "Pasif üreticilerin telefonlarını temizle": son 90 / 180 / 365 gündür (varsayılan 180) işlemi olmayanlar; işlem = kart
  oluşturma, silinmemiş cari hareketi ya da kantar araç zamanı. Tarayıcıda listelenir, onaydan sonra sırayla yazılır.
- **Ayar (Karar D1, hasat kuralı):** varsayılan kapalı; bu tarayıcının `zd_uretici_tel` ayarı (Ayarlar → "Üretici telefonu").
  Kapalıyken alan, onay kutusu, maske, Ara/SMS ve telefonla arama yoktur. Kapalıyken de kayıtlı numara not/plaka yazımında korunur
  (`telefonuKoru`) ve kartta numara varsa "Telefonu sil" çalışır.
- **Kod:** `js/telefonHesap.js` (saf), `js/ureticiTelefon.js` (ekran). kasa.js ve cari.js'e yalnız bağlantı satırları eklendi.
  Android patron: `UreticiTelefon` (saf; JS ile ortak sonuç) ve `UreticiTelefonGorunum` (maskeli satır + `ACTION_DIAL` "Ara"; izin yok).
- **Testler:** `tests/sira_web/telefon.mjs`, `tests/sira_worker/telefon_dokum.mjs`, `tests/patron_app/UreticiTelefonTest.java`.
  Yasal metin taslağı: `docs/yasal-taslak-yd2.md` (yayınlanmaz).

### Yeni panel düzeni (v6) — yönetim (YD7)

- **Kapsam:** yalnız yeni görünüm (`html.yeni-panel.v6`); eski görünüm (sol menü yok) ve havuzcu aynı. Göç, sunucu ucu ve iş kuralı yok.
  Kod: `js/v6Yonetim.js` (menü, yönlendirme, makine, ayarlar), `js/v6Guvenlik.js` (anahtar, kullanıcılar), `js/v6Sistem.js`,
  saf `js/v6YonetimHesap.js`, `v6-yonetim.css`; `v6Kabuk.js` → `v6YonetimKur/Sayfa/Verisi`. `MENU` dizisi değişmez.
- **Menü:** "Kayıtlar" v6 menüsünde gösterilmez; kart (id'ler aynı) Raporlar'a "Kayıtlar" sekmesi olarak alınır, `#kayitlar` →
  `#rapor` + Kayıtlar sekmesi (`replaceState`). "Kullanım" menüde ve başlıkta "Sistem & Kullanım" yazılır (`#kullanim` aynı).
  "Masraflar" (karar M/a) yalnız v6 menüsünde gizlenir; `#masraflar` sayfası (dönemlik kalem dökümü) aynen kalır, yönlendirilmez.
  Kasa'da "Masraflar" süzgeci basılıyken süzgeç çubuğunun ardında "Dönemlik masraf dökümü →" (`#masraflar`); o sayfada menüde
  "Kasa" seçili görünür. kasaDefteri.js değişmez.
- **Ayarlar:** mevcut kartlar aynı düğümlerle iki sütuna alınır; "Aktif modüller" yalnız durum gösterir (açma/kapama mevcut kartlarda);
  YD4 kartı "YD4 ile gelecek". SMS kartı bugünkü hâliyle.
- **Fabrika anahtarı:** mevcut kart (QR/parola, parola ile yükleme, iki adımlı "Anahtarı yenile") aynen; yanına durum, parmak izi
  (`ayar.anahtar_izi`), şifrelenen bilgiler ve "Kontrollü anahtar yenileme" notu. Yenileme yeni anahtar oluşturur; mevcut şifreli kayıtlar
  yeniden şifrelenmez, eski anahtarla yazılanlar okunamaz olur. Yüklü cihazlar kaydedilmez ("—"). Kurtarma kartı ve `.zkey` yok.
- **Kullanıcılar:** satırlara rol / "Bu oturum (sen)" / korumalı hesap rozetleri; rol yetki matrisi YD1 kuralının metnidir
  (`yetki.yonetim_patron`'u yansıtır). "Pasife al" yok (sunucu ucu yok).
- **Sistem & Kullanım:** bağlantı (saha modunda kuyruk rozeti), tahmin isabeti (`/gun` → `isabet`), sürüm (önbellek adı = `sw.js` SURUM),
  kısayollar (F2, /, Esc, `?saha=1`). Kapasite önerisi ve ayrıntılı saklama takvimi YD4 ile gelir. Bugünkü saklama kuralları:
  - Şifreli isimler: Fabrika anahtarıyla tarayıcıda çözülür; sunucuda teslimden 24 saat sonra, iptalde gelişten 24 saat sonra silinir. Yağını almamış müşterinin adı en çok 7 gün (gelişten) durur.
  - Liste maskeleri ve sıra sayfası özeti: Maskeli ad ve elle giriş özeti sunucuda gelişten 24 saat sonra silinir.
  - Sıra satırları: Kod, sıra no, kasa, kg, durum ve saatler; 90 gün sonra silinir.
  - SMS için telefon numarası: Yalnız SMS açık fabrikada, fabrika anahtarıyla şifreli ve geçici; SMS gidince silinir, gönderilmeyen 24 saatte temizlenir.
  - Onaylı üretici telefonu: Şifreli, silinene kadar; Telefonu sil ya da pasif üretici temizliği (90/180/365 gün) ile silinir.
- **Testler:** `tests/sira_web/v6yonetim.mjs`; `tests/sira_e2e/e2e.mjs` YD7 senaryoları.

### Üç istasyon (YD3)

- **Akış:** tek etiket malla dolaşır ve üç yerde okutulur; okutmanın anlamını tabletin istasyonu belirler. Ofis kaydı açar ve
  etiketi basar → havuz istasyonu (havuzcu tableti) mal havuza girerken okutur → sıra "işleniyor" → dolum istasyonu (aynı havuzcu
  kullanıcısı, cihaz ayarı "Dolum") yağı girer → "bitti" + yağ → ofis etiketi okutur ya da "Ödeme bekliyor"dan seçer → mevcut teslim
  akışı. Yeni rol yok (`kullanici.rol` CHECK aynı).
- **Göç (`goc-istasyon.sql`, `goc-sms`'ten sonra):** `sira.havuz_no` (1–5), `sira.goz_no` (1–9); `yaghane.istasyon_acik` (0/1,
  varsayılan 0), `havuz_sayisi` (1–5, varsayılan 1), `goz_sayisi` (0–9; 0 = göz seçimi kapalı), `fis_turu` ('fis' | 'etiket58'),
  `sms_kayit_acik`, `sms_isleme_acik` (0/1, varsayılan 0). `sms_kuyruk` yeniden kurulur (`olay_tur` CHECK'ine `KAYIT_ALINDI`,
  `ISLEME_BASLADI`); satır sayısı bekçisi var. Tekrar çalıştırma ilk ALTER'da "duplicate column" ile durur. `schema.sql` değişmez.
  Göç yoksa (`sema.mjs` → `gocIstasyonVar`) akış kapalı sayılır, başlatmadaki havuz/göz yok sayılır, yalnız yeni ayarların yazımı
  503 `GOC_GEREKLI`.
- **Uçlar (yeni uç yok):** `/gun` → `ayar.istasyon {goc, acik, havuz_sayisi, goz_sayisi, fis_turu}` ve satırlarda `havuz_no`, `goz_no`;
  `PUT /ayar` yeni dört alan (YD1 kısıtlı alanlarına eklendi); `POST /sira/:id/baslat` isteğe bağlı `havuz_no`/`goz_no` (fabrika
  ayarına göre aralık denetimi, yazımdan önce); `geri` (işleniyor → sırada) havuz/göz'ü de siler. Dolum mevcut uçlarla: işleniyor →
  `bitti {yag_kg}` (tek işlem), sırada → `baslat` + `bitti` (kuyrukta sırayla), bitti → `yag` (düzeltme). `PUT /sms/ayar`
  `sms_kayit_acik`, `sms_isleme_acik`; `/sms/kayit` en çok 4 paket.
- **Okutma tarayıcıda:** QR linkinden (`/s/<token>` ya da `/<token>`) yalnız token alınır, `#` parçası (liste anahtarı) ilk adımda
  atılır (`okutmaHesap.js` → `okutulanCoz`); 4 haneli kod da kabul. Eşleştirme `/gun` listesinde; sunucuya okutma isteği gitmez.
  Kamera: Android Chrome `BarcodeDetector` + `getUserMedia` (`_headers` → `camera=(self)`); destek/izin yoksa büyük kod kutusu
  (her zaman görünür). Ofiste klavye gibi yazan USB barkod okuyucu aynı kutuya yazar (Enter ile).
- **Havuzcu tableti (`js/istasyon.js`):** akış açıkken "Bu tablet: Liste / Havuz / Dolum" (`zd_istasyon`, varsayılan Liste); kapalıyken
  DOM'a hiçbir şey eklenmez (havuzcu.html değişmedi). Havuz: önünde bekleyen varsa sorar (engellemez), birden çok havuzda tablet bir kez
  sorar (`zd_istasyon_havuz`: 1..N ya da "sor"), göz açıksa "Göz 1…N"; 5 sn "Geri al" = `geri`. Zaten işlemde/bitti → hiçbir şey
  gönderilmez. Dolum: rakam tuş takımı, birim `yag_birimi`; sıradaysa "havuza okutulmamış" uyarısı; yağı yazılmışsa mevcut değer.
  Wake Lock (yoksa sessiz), ses + titreşim.
- **Ofis (`js/ofisIstasyon.js`):** Ayarlar'da "İstasyon akışı" kartı (göç varsa); akış açıkken "Etiket okut · Ödeme bekliyor"
  (bugün, `bitti` + yağ yazılmış + teslim boş). Seçim/okutma mevcut `teslimEt`'i çağırır; kasa ve tahsilat koduna dokunulmadı.
- **58 mm etiket (`fis.js` → `etiketSatirlari`, `etiketYazdir`):** `fis_turu = 'etiket58'` iken ofis ve havuzcu "Fiş yazdır"
  etiketi basar: en üstte tam ad soyad (yalnız tarayıcıda çözülmüşse; uzun ad küçülür, kısaltılmaz), çok büyük sıra no + kod, 38 mm
  QR, tarih-saat · fabrika kısa adı; tanıtım satırları yok. Sabit sayfa `@page 58mm 60mm`: kesik etikete sığar, ruloda tek sayfa.
- **SMS:** `KAYIT_ALINDI` kayıtta tetiklenir ("Sıranız alındı. Sıra no 23, kod 1234. Takip: <link>"; link `#` taşımaz);
  `ISLEME_BASLADI` satır işleniyor olunca bir kez (kaynak fark etmez), başlatma geri alınırsa gönderilmemişse IPTAL + numara NULL;
  `SIKIM_BITTI` tetiği aynı, istasyon akışı açıkken metni "Yağınız hazır, ofise geçebilirsiniz. Kod 1234." (rakamsız), kapalıyken
  bugünkü metin. Yeni iki türün ayrı anahtarı var (varsayılan kapalı); SIKIM_BITTI bugünkü gibi genel `sms_acik`'e bağlı. Tür başına
  sıra başına tek satır (`op_id`); günlük limit, `SMS_DURDU`, 24 saat temizliği yeni türleri de kapsar. Ayarı kapatılan türün
  bekleyeni gönderilmez. Risk: `SMS_KOPRU_URL` modunda ISLEME_BASLADI, 5 sn "Geri al"dan önce gidebilir (erteleme eklenmedi).
- **Panel / TV:** ofis tablosunda işlenen satırın Durum hücresinde "Havuz 2 · Göz 3"; TV'de yalnız "Havuz 2", ad gösterimi değişmedi.
- **Tahmin (K11):** değişmedi; bütün gözlerin tek dekantöre gittiği varsayılır. Paralel hat tahmini YD4'e bırakıldı.
- **Testler:** `tests/sira_worker/istasyon.mjs`, `tests/sira_web/istasyon.mjs`, `tests/sira_e2e/e2e.mjs` YD3 senaryosu.

### Uzaktan destek (YD9)

Amaç: sistemi kuran kişi (sistem sahibi) fabrikaya gitmeden ve fabrikayı uğraştırmadan arızayı görsün ve çözsün. Varsayılan
fabrika davranışı değişmez (izin kapalı, konsol yalnız anahtarla); her ekranda çalışan tek yenilik boşta güncellemedir.

- **Göç (`goc-destek.sql`, `goc-stok`'tan sonra):** `yaghane.yenile_zaman` (ms), `yaghane.destek_izni` (0/1, varsayılan **0**),
  `oturum.destek` (0/1; yalnız ALTER, tablo yeniden kurulmaz), `hata_kaydi`, `ekran_surum`, `destek_konsol`; `olay` yeniden kurulur
  (`DESTEK_ACILDI`, `DESTEK_KAPANDI`, `DESTEK_ISLEM` + `destek`, `islem` sütunları; satır sayısı bekçisi). Tekrar çalıştırma ilk
  ALTER'da durur. Göç yoksa (`destek.mjs` → `gocDestekVar`): `POST /hata` 503 (istemci susar), `/api/destek/*` 404, `/gun`'a göç
  alanı eklenmez, `destek_izni` yazımı 503.
- **A. Hata bildirimi:** `js/hataBildir.js` `ortak.js` üzerinden bütün yaghane sayfalarında yüklenir (HTML'ler değişmedi):
  `error`, `unhandledrejection` ve `api()` içinde 5xx / JSON olmayan beklenmedik cevap. Ağ reddi ve 4xx gönderilmez. Alanlar yalnız
  sürüm, sayfa (ofis/panel/havuzcu/istasyon/tv), görünüm (eski/yeni/saha), tür (hata/soz/api/cevap), temizlenmiş mesaj (≤ 200),
  dosya:satır, tarayıcı ailesi, uç adı (kimlikler `:id`, tokenlar `:t`), HTTP kodu. Temizleme istemcide ve sunucuda (`src/hata.mjs`)
  aynı kurallarla iki kez: URL `?`/`#` parçaları, e-posta, tırnak içi metin, telefon, 22+ karakterlik token/şifreli veri, 4+ haneli
  sayılar `…` olur (ortak vektörler: `tests/sira_web/hata-vektorleri.json`). Tırnaksız düz ad yakalanamaz; bu yüzden kod hata
  metnine ad koymaz. Sunucu: rol oturumdan (ofis/havuzcu/patron/destek; kullanıcı adı yazılmaz), aynı imza (sayfa+tür+mesaj+yer)
  günde tek satır (`sayi` artar), fabrika başına günde 200 satır (yeni imza sessizce düşer), 14 gün (saatlik temizlik).
- **B. Kendiliğinden güncelleme (`js/guncelle.js`, `js/surum.js`):** `/gun` cevabında `web_surum` = ASSETS'teki `/yaghane/sw.js`
  SURUM (Worker'da 5 dk önbellek). Ekran kendi `surum.js` sürümüyle farklıysa yeni sürüm hazırdır. Ofis ve TV'ye service worker
  eklenmez; havuzcu/saha ekranlarında sw güncellemesi (5 dk + sekme görünür olunca `registration.update()`; yeni sw devralınca) aynı
  boşta kuralına bağlanır. `yenile_zaman`, ekranın açılış anından (ilk `/gun`'daki sunucu saati) yeniyse fabrika çapında yenileme.
  Boşta: form/modal açık değil, odakta giriş yok, kaydedilmemiş yazı yok, yazdırma yok, `zs_kuyruk`/`zs_ofis_kuyruk` boş ve gönderim
  yok, son 60 sn dokunma/tuş yok; TV her zaman boşta. Yenilenince 5 sn "Sistem güncellendi"; 30 dk boşta olunmazsa zorlanmaz, şerit
  "Yeni sürüm hazır — Yenile". Döngü koruması: aynı hedef için 10 dk içinde ikinci kez kendiliğinden yenilenmez (şerit çıkar). Ekran
  `/gun` isteğinde `X-ZS-Surum` / `X-ZS-Sayfa` gönderir; sunucu `ekran_surum`'a en çok 15 dk'da bir yazar (14 gün).
- **C. Destek konsolu (`/destek/`, `src/destek.mjs`):** Worker secret `DESTEK_ANAHTARI` (≥ 32 karakter; değeri hiçbir dosyada yok)
  yoksa `/api/destek/*` 404. Giriş: rastgele anahtarlı HMAC ile sabit süreli karşılaştırma; `giris_deneme` ile IP başına 5 / 10 dk ve
  genel 20 / 10 dk. Başarıda `destek_konsol` (yalnız özet) + ayrı çerez `zs_destek` (`Path=/api/destek`, 8 saat). Liste: kısa ad,
  son etkinlik, bugünkü sıra, açık modüller, SMS (açık/durdu/sağlayıcı hazır), ekran sürümleri, 24 saat hata sayısı, izin; ad,
  plaka, telefon, tutar, kullanıcı adı yok. Ayrıntı: 14 gün hata kayıtları, "Ekranları yenile", "Destek oturumu aç/kapat".
- **Destek oturumu:** patron Ayarlar'daki "Uzaktan destek erişimi" kartından açar (`PUT /ayar {destek_izni}` yalnız patron). İzin
  açılınca fabrikaya gizli kullanıcı `~destek-<id>` açılır (rol ofis, patron 0, `kullanilamaz$…` özeti; ad giriş desenine uymaz;
  Kullanıcılar listesinde, sayımda, şifre/silme uçlarında görünmez; olaylarda "Destek"). Konsol 2 saatlik `oturum.destek = 1`
  açar ve normal `zs_oturum` çerezini yazar; ofis paneli yeni sekmede açılır (`destekGorunum.js`: şerit, isimler "(gizli)",
  yasak düğmeler gizli). `oturumBul` destek oturumunu yalnız `yaghane.destek_izni = 1` iken kabul eder; izin kapanınca gizli
  kullanıcının oturumları silinir ve `DESTEK_KAPANDI` yazılır.
- **Yetki (varsayılan RET):** `oturumGerekli` içinde `destekKapisi`: yalnız beyaz liste — okuma (`/gun`, `/rapor`, `/sms`,
  `/bakim`, `/depo`, `/ambalaj`, `/pirina`), `POST /hata`, `PUT /ayar` (YD1 kısıtlı alanlar dahil; `yonetim_patron` ve
  `destek_izni` hariç), `baslat` / `bitti` (yağ/asit olmadan) / `tasi` / `geri` (teslimi geri alma hariç), `durakla`,
  `PUT /sms/ayar`. Geri kalan her uç 403 `DESTEK_YASAK` (kayıt, yedek kod, iptal, teslim, yağ, düzelt, maske, tartım, üretici,
  cari, kasa, gün sonu, kullanıcılar, anahtar, SMS kayıt/gönder/temizle/bekleyen, patron uçları, stok ve bakım yazımı). Her izinli
  yazma `olay`'a `DESTEK_ISLEM, destek = 1, islem` olarak; açılış patrona mevcut `patronItele` ile bildirilir. Patron
  `GET /api/yaghane/destek-islemleri` ile kartta görür.
- **Testler:** `tests/sira_worker/destek.mjs`, `tests/sira_web/destek.mjs`, `tests/sira_e2e/e2e_yd9.mjs` (yazıldı, denetçi çalıştırır).

### Uzaktan destek — destek ekranı ve konsol eklentileri (YD9.1)

Göç yok: mevcut `olay.eski` / `olay.yeni` / `olay.islem` sütunları ve `destek_konsol.ozet` kullanılır.

- **A. Destek ekranı (`js/destekEkrani.js`):** `/gun`, göç varken ofis rolündeki (patron dahil) **destek olmayan** oturumlara
  `destek_ekrani` döner: açık destek oturumu yoksa `{acik: false}` (tek sorgu); varsa `{acik, bitis, hata_24s, satirlar}`.
  `satirlar`: son `DESTEK_ACILDI`'dan bu yana `destek = 1` olaylar (en çok 100), yalnız `id, zaman, kod, islem, sira_no, eski,
  yeni`; ad, kod, kg, tutar, telefon yok. Havuzcuda ve destek sekmesinde alan yoktur (destek sekmesi bugünkü `destek: true`).
  Pencere yalnız `ofis.html`'de (eski/yeni/saha görünümü) açılır: koyu zemin, eş aralıklı yazı, yanıp sönen yeşil nokta,
  küçültme (`sessionStorage zs_destek_ekrani_kucuk`), gövdeye alt boşluk. Açılış taraması pencereyi açan `/gun` isteğinden
  ölçülür (gidiş-dönüş ms, `web_surum` / `SURUM`, `simdi` ile saat farkı, `zs_kuyruk` + `zs_ofis_kuyruk`, `sms.bekleyen` /
  `saglayici_hazir`, `hata_24s`); ölçülemeyen değer "ölçülemedi" yazılır, uydurulmaz. Yeni olaylar 15 sn'lik yoklamayla gelir.
  `acik` düşünce (konsoldan kapatma, süre dolumu, izin kapanması) "Destek oturumu kapatıldı. İyi çalışmalar." yazılır, pencere
  60 sn sonra kalkar. Oturum yokken DOM'a hiçbir şey eklenmez.
- **Ayar önce → sonra:** destek isteği başına tek `DESTEK_ISLEM`. `PUT /ayar` ve `PUT /sms/ayar`'da `destekKapisi` yazımdan önce
  fabrika satırının kopyasını alır; `ayarDegisimi` (saf) yalnız bir sayısal alan değiştiyse `islem = ayar_kapasite`,
  `ayar_gun_baslangic` (dakika), `ayar_hak_orani`, `ayar_havuz`, `ayar_goz`, `ayar_kasa|kantar|bakim|istasyon` (0/1),
  `sms_ayar_esik|limit|acik` ve `eski`/`yeni` yazar; aksi hâlde `ayar` / `sms_ayar` ve `yeni` = değişen alan sayısı
  ("Ayar güncellendi (N alan)"). Para alanlarının (`ucret_kg`, `teneke16_kurus`, `bidon5_kurus`) ve `yag_birimi`,
  `sms_saglayici`'nın değeri hiçbir zaman yazılmaz, yalnız sayılır. `durakla`: `yeni` = 1 (duraklatıldı) / 0 (devam).
- **B. Konsol "Bu cihazı 30 gün hatırla":** `POST /api/destek/giris {anahtar, hatirla}`; `hatirla === true` → 30 gün, değilse
  8 saat; çerez `Max-Age` ömre eşit, `Path=/api/destek; HttpOnly; Secure; SameSite=Strict`. Parmak izi:
  `HMAC-SHA256(DESTEK_ANAHTARI, "zs-destek-konsol")`'ün ilk 16 karakteri; `destek_konsol.ozet = sha256(iz + ":" + çerez)`.
  Anahtar değişince hiçbir satır eşleşmez, bütün konsol oturumları 401 alır (dağıtımda o an açık konsol oturumları bir kez
  düşer). `POST /api/destek/cikis-hepsi` (konsol oturumu gerekir) bütün konsol oturumlarını siler.
- **C. Konsol telefonda:** 600 px altında tablolar kart düzeni (`td[data-etiket]::before`), "Ayrıntı" kartın altında,
  `overflow-wrap: anywhere`, yatay kaydırma yok; geniş ekranda tablo aynı.
- **D. Destek oturumunda yasak işlemler:** dört katman — `panel-menu.js` (`gorunurOgeler(…, {destek})` yasak sayfaları düşürür,
  boş kalan grup başlıkları kaybolur; `sayfaCoz(…, {destek})` yasak adresi Gösterge paneline çevirir), `stil.css` (yasak hedefli
  bağlantı ve düğmeler gizli), `destekGorunum.js` tık koruması (yakalama evresinde, istek atmadan "Destek oturumunda bu işlem
  yapılamaz"), `ortak.js api()` koruması (istemci beyaz listesi `istemciIzinli` = sunucudaki `DESTEK_IZINLI` +
  `destekGovdeDenetle`; listede olmayan uca `fetch` çağrılmaz, 403 `DESTEK_YASAK` döner). Normal oturumda hiçbiri çalışmaz.
- **Testler:** `tests/sira_worker/destek_ekrani.mjs`, `tests/sira_web/destek_ekrani.mjs`, `tests/sira_e2e/e2e_yd9_1.mjs`
  (yazıldı, denetçi çalıştırır). Web sürümü zs-39.

### YD11 cihaz uçları

Fabrika cihazlarının (ofis, kantar, havuz, dolum, TV) davetle tek seferde kurulması, uçtan uca şifreli anahtar aktarımı,
cihaz listesi/iptali, kurtarma kartı onayı ve anahtar uyuşmazlığı kilidi (`goc-cihaz.sql`, `cloud/zeytin-sira/src/cihaz.mjs`).
Bu sözleşme hem web paneli hem de ilerideki Android patron uygulaması (**YD11-B**) tarafından kullanılır.

#### Kriptografi ve kırmızı çizgi (K3 + S1)

- Fabrika anahtarı (`sir`, 20 bayt), parola (`parolaYaz`), çözülmüş kişisel veri ve davet gizli parçası (`gizli`, 32 bayt)
  Worker'a, D1'e, günlüklere, `olay`'a ve hata bildirimlerine **ASLA** yazılmaz.
- **Davet bağlantısı:** `https://sira.zeytindefteri.tr/kur/#d=<belirteç>.<gizli>`.
  - `<belirteç>`: sunucunun ürettiği 32 bayt rastgele değer (43 karakter b64u); D1'de yalnız `ozet = SHA-256(belirteç)` tutulur.
  - `<gizli>`: patron istemcisinin ürettiği 32 bayt rastgele değer (43 karakter b64u); yalnız URL `#` parçasında yeni cihaza geçer,
    sunucuya hiç gönderilmez.
- **Anahtar aktarımı (yalnız WebCrypto):**
  1. Patron davet açarken geçici, dışa aktarılamaz ECDH P-256 `(P_priv, P_pub)` üretir; `patron_acik_anahtar` (ham 65 bayt,
     `0x04 || X || Y`, 87 karakter b64u) davet kaydında zorunludur.
  2. Yeni cihaz geçici `(C_priv, C_pub)` üretip `POST /api/kur/esles` ile `C_pub`'ı gönderir (ilk açık anahtar kilitlenir).
  3. İki taraf da 4 haneli eşleşme kodunu (SAS) gösterir:
     `SHA-256("zeytin-sira-eslesme|" + P_pub + "|" + C_pub)` ilk 4 bayt big-endian `% 10000` → `"XX · YY"`.
  4. `ofis`, `kantar`, `dolum` ve YD70-A’dan itibaren yeni `havuz` (`anahtarli = 1`) için ortak sır `Z = ECDH(P_priv, C_pub)` (256 bit),
     aktarım anahtarı `K = HKDF-SHA256(IKM = Z, salt = raw32(gizli), info = "zeytin-sira/eslesme/" + kisa_ad + "/" + davet_id + "|" + P_pub + "|" + C_pub)` → AES-GCM-256.
     `AAD = "zeytin-sira-anahtar|" + kisa_ad + "|" + davet_id + "|" + P_pub + "|" + C_pub`.
     `sifreli_anahtar = "1." + b64u(iv(12) || ct(20) || tag(16))`.
  5. `tv` (`anahtarli = 0`) anahtar almaz. `sifreli_anahtar` üretilmez ve sunucu tarafından kabul edilmez.
  6. Sekme yenilenirse veya `P_priv`/`gizli` RAM'de yoksa davet onaylanamaz; reddedilip yeni davet açılır.
  7. Tamamlanınca (`/api/kur/tamamla`), reddedilince veya 10 dakika dolunca `patron_acik_anahtar`, `cihaz_acik_anahtar`,
     `sifreli_anahtar` ve `eslesme_ozet` sütunları `NULL` yapılır.

#### Yönetim uçları (ofis/patron oturumu; `yonetim_patron = 1` ise yalnız patron; cihaz/destek oturumu `403`)

- **`GET /api/yaghane/cihazlar`**
  - Cevap `200`: `{ "cihazlar": [{ "id": 1, "ad": "Dolum tableti 1", "rol": "dolum", "anahtarli": true, "kalici_depolama": true, "olusturma": 1700000000000, "son_gorulme": 1700000900000, "son_surum": "zs-40", "iptal_zaman": null, "ekleyen": "patron1" }] }`.
- **`POST /api/yaghane/cihazlar/davet`**
  - İstek: `{ "ad": "Dolum tableti 1", "rol": "ofis|kantar|havuz|dolum|tv", "patron_acik_anahtar": "<87 krk b64u>" }`.
  - Cevap `201`: `{ "id": 12, "belirtec": "<43 krk b64u>", "rol": "dolum", "ad": "Dolum tableti 1", "anahtarli": true, "bitis": 1700000600000 }`.
  - Hatalar: `400 GECERSIZ_ISTEK` (ad/rol/açık anahtar eksik), `409 ANAHTAR_YOK` (anahtarlı rol ama fabrika anahtarı yok), `503 GOC_GEREKLI`.
- **`GET /api/yaghane/cihazlar/davetler`**
  - Cevap `200`: `{ "davetler": [{ "id": 12, "ad": "Dolum tableti 1", "rol": "dolum", "anahtarli": true, "durum": "bekliyor", "olusturma": 1700000000000, "bitis": 1700000600000, "patron_acik_anahtar": "…", "cihaz_acik_anahtar": "…" }] }` (yalnız süresi dolmamış etkin davetler).
  - Not: Açık panel aynı bekleyen listeyi 15 sn `/api/yaghane/gun` cevabındaki `bekleyen_davetler` alanında da alır.
- **`POST /api/yaghane/cihazlar/davet/:id/onayla`**
  - İstek: `{ "patron_acik_anahtar": "<87 krk b64u>", "sifreli_anahtar": "1.<b64u>" }` (`tv` için `sifreli_anahtar` gönderilmez).
  - Cevap `200`: `{ "ok": true, "id": 12, "cihaz_id": 5, "durum": "onaylandi" }`. `olay` tablosuna `CIHAZ_EKLENDI` yazılır.
  - Hatalar: `400 GECERSIZ_ISTEK`, `404 YOK`, `409 DAVET_GECERSIZ`, `409 ANAHTAR_UYUSMAZ`.
- **`POST /api/yaghane/cihazlar/davet/:id/reddet`**
  - İstek: `{}`. Cevap `200`: `{ "ok": true, "id": 12, "durum": "reddedildi" }`. Anahtar alanları anında `NULL` yapılır.
- **`DELETE /api/yaghane/cihazlar/:id`**
  - Cevap `200`: `{ "ok": true, "id": 5, "iptal_zaman": 1700005000000 }`. `olay` tablosuna `CIHAZ_IPTAL` yazılır.
  - **S2 iptal kodu:** İptal edilen cihazın oturum satırı 30 gün boyunca `iptal_zaman` bağlı kalır (hiçbir istekte kabul edilmez) ki
    cihazın bir sonraki isteği kesin olarak `401 { "hata": "CIHAZ_IPTAL", "mesaj": "Bu cihazın yetkisi iptal edildi." }` alsın.
    Cihaz yerel anahtarını (`zs_anahtar_*`) **yalnız** bu açık `CIHAZ_IPTAL` kodunda silip `/kur/?iptal=1` ekranına döner.
- **`POST /api/yaghane/kurtarma-karti`**
  - İstek: `{}`. Cevap `200`: `{ "ok": true, "kurtarma_karti_zaman": 1700000100000 }`. Anahtar yenilenince (`PUT /api/yaghane/anahtar`) sıfırlanır (`NULL`).

#### Kurulum uçları (yeni cihaz, oturumsuz)

- **`POST /api/kur/esles`**
  - İstek: `{ "belirtec": "<43 krk b64u>", "cihaz_acik_anahtar": "<87 krk b64u>" }`.
  - Cevap `200`: `{ "davet_id": 12, "durum": "bekliyor", "fabrika_ad": "…", "kisa_ad": "…", "rol": "dolum", "cihaz_ad": "Dolum tableti 1", "anahtarli": true, "patron_acik_anahtar": "…", "eslesme_jetonu": "<43 krk b64u>", "bitis": 1700000600000 }`.
  - İkinci cihaz aynı belirteçle istek atarsa `409 DAVET_KULLANILDI`; süresi dolmuş/reddedilmiş/tamamlanmışsa `410 DAVET_GECERSIZ`.
- **`POST /api/kur/durum`**
  - İstek: `{ "belirtec": "<43 krk>", "eslesme_jetonu": "<43 krk>" }`.
  - Cevap `200`: `{ "durum": "bekliyor|onaylandi", "patron_acik_anahtar": "…", "anahtar_izi": "…|null", "sifreli_anahtar": "…|null" }`. Onay öncesi `sifreli_anahtar` her zaman `null`.
- **`POST /api/kur/tamamla`**
  - İstek: `{ "belirtec": "<43 krk>", "eslesme_jetonu": "<43 krk>", "kalici_depolama": true|false|null, "surum": "zs-40" }`.
  - Cevap `200` + `Set-Cookie: zs_oturum=…`: `{ "ok": true, "cihaz_id": 5, "rol": "dolum", "kisa_ad": "…", "hedef": "/yaghane/havuzcu.html" }`.

#### Cihaz oturumu yetkileri (varsayılan RET, K1 + S3)

Tüm cihaz oturumları kullanıcı yönetimi, anahtar, kurtarma kartı, destek izni/işlemleri, cihaz yönetimi, patron uçları ve
`POST /api/yaghane/cikis` için `403 CIHAZ_YASAK` alır. 60 gün görülmeyen cihaz saatlik temizlikte iptal edilir (`CIHAZ_IPTAL`, `islem = 'zaman_asimi'`).

- **`ofis`:** ofis günlük iş, rapor, ayar (`yonetim_patron` geçerli), üretici, cari, kasa, gün sonu, stok, bakım, SMS.
- **`kantar`:** `GET /gun`, `POST /hata`, `POST /sira`, `POST /yedek`, `PUT /sira/:id/maske`, `POST /sira/:id/{tartim,parca,duzelt,iptal,tasi,geri}`, `GET/POST/PUT /uretici`, `POST /sms/kayit`.
- **`havuz`** cihazı günlük listeyi okur, hata bildirir, başlatır ve başlatmayı geri alır. Nöbet, göz ve sınırlı bitirme izinleri YD15, YD68 ve YD69 bölümlerinde açıklanır.
- **`dolum` (en az yetki):** yalnız `GET /gun`, `POST /hata`, `PUT /sira/:id/maske`, `POST /sira/:id/bitti`, `POST /sira/:id/yag`, `POST /sira/:id/duzelt` (yalnız `yag_kg`/`asit`), `POST /sira/:id/geri` (`teslim`/`iptal` hariç).
- **`tv`:** yalnız `GET /gun`, `POST /hata`.

#### Anahtar uyuşmazlığı kilidi (K7 + S4)

- Şifreli veri (`ad_maske` veya `*_sifreli`) yazan isteklerde istemci `X-Anahtar-Izi` başlığında yerel anahtarın tam `iz` değerini
  (kısaltmadan) gönderir. Sunucu `yaghane.anahtar_izi` ile sabit sürede karşılaştırır; uyuşmazsa `409 ANAHTAR_UYUSMAZ` döner.
  Başlık yoksa (eski istemci) ya da şifresiz işlemde bugünkü davranış sürer. Web sürümü `zs-40`.

### Mal kabul akışı (YD12)

Amaç: sahadaki traktör (dökme) ve transit (parçalı: box / çuval / kasa) mal kabulünü ofis (eski ve yeni görünüm) ile
kantar/ofis tabletlerinde (YD11) kurmak. Varsayılan kapalıdır (`kabul_acik = 0`, hasat kuralı); kapalıyken ve göçsüz
şemada mevcut ekranlar ve uçlar değişmez.

- **Göç (`goc-kabul.sql`, `goc-kantar.sql` sonrası):** `yaghane.kabul_acik` (0/1, varsayılan 0), `yaghane.box_dara_kg` (REAL NULL);
  yeni `kabul` tablosu (`id, yaghane_id, gun, plaka_sifreli, tur ('dokme'|'parcali'), brut_kg, dara_kg, net_kg, tartim_kaynak,
  durum ('isim_bekliyor'|'tamam'|'iptal'), olusturma, kapanis`); `sira` tablosu yeniden kurulmadan eklenen sütunlar:
  `kabul_id`, `kap_turu` (`CHECK (kap_turu IS NULL OR kap_turu = 'box')`), `yer_sifreli`, `bidon_adet`, `bidon_lt`.
  Göç yoksa (`sema.mjs` → `gocKabulVar`) tüm kabul uçları `503 GOC_GEREKLI` döner; `/gun` mevcut biçimini korur.
- **Geldiği yer şifrelemesi (`anahtar.js`):** köy/mevki adı kişisel veriyle birleşince kişiyi belirleyebildiği için
  ayrı HKDF bilgisi (`"zeytin-sira/yer/" + kisaAd`) ve ayrı AAD (`"zeytin-sira-yer|" + kisaAd`) ile AES-GCM-256 şifrelenir
  (`sira.yer_sifreli`, en çok 40 karakter / 80 bayt). Sunucu düz köy adı görmez. `kabul.plaka_sifreli` 24 saatte, `kabul` satırları
  ve `sira.yer_sifreli` bağlı `sira` satırıyla birlikte 90 günde temizlenir (`temizlik.mjs`). Getirilen bidon (`bidon_adet`, `bidon_lt`)
  kişisel veri değildir, düz sayı tutulur.
- **Uçlar (`src/kabul.mjs`):**
  - `GET /api/yaghane/kabul?gun=&durum=` — kabul listesi (`parca_sayisi`, `sira_idler`).
  - `POST /api/yaghane/kabul` — araç kabulü açar (`tur: 'dokme'|'parcali'`, şifreli plaka, brüt kg).
  - `POST /api/yaghane/kabul/:id/parca` — mal sahibi ekler ve `sira` satırı açar. Dökmede atomik iyimser kilit (`WHERE durum = 'isim_bekliyor'`):
    eşzamanlı ikinci cihaz `409 KABUL_KAYDEDILDI` alır. Box seçiliyse fabrika `box_dara_kg` (veya parça bazlı değer) düşülüp `dara_kg`
    ve net `kg` hesaplanır; çuval ve kasada ek dara düşülmez.
  - `POST /api/yaghane/kabul/:id/dara` — ismi henüz girilmemiş dökme araçta ön dara kaydı.
  - `POST /api/yaghane/kabul/:id/kapat` — parçalı kabulü kapatır (`tamam`); `POST /api/yaghane/kabul/:id/iptal` — parçasız kabulü iptal eder.
- **Sıra adaleti:** Kabulden açılan her `sira` satırında `sira.gelis = kabul.olusturma` yazılır ve `sira.konum` mevcut `sirada`
  kuyruğunda `kabul.olusturma` zamanına göre hesaplanır (`adilKonumHesapla`). İsmi geç girilen traktör ya da transit sıradaki
  yerini kaybetmez; kendisinden önce gelenleri geçmez, sonra gelenlerin önüne yerleşir.
- **Tahmini yağ ve bidon uyarısı (`kabulHesap.js`):** `/gun` → `ayar.kabul.sezon_randiman` (1 Eylül sezon başından `sira` + `gun_ozet`
  ağırlıklı ortalaması). Getirilen bidon girilmişse ve toplam litre < `round(net_kg / sezon_randiman)` ise kayıt ekranında, 58 mm etikette
  (`"Bidon eksik ~70 lt"`) ve dolum istasyonunda (`istasyon.js`) engelleyici olmayan uyarı gösterilir. Bidon alanları boşsa uyarı çıkmaz.
- **İsimli kayıt SMS'i (`KAYIT_ALINDI`, `src/sms.mjs`, `js/sms.js`):** `kabul_acik = 1` ve `sms_kayit_acik = 1` iken net kg kesinleşince
  tetiklenir (dökmede dara girilince `smsNetKesinlesti`, parçalıda parça kaydedilince). Ofis sekmesi `/sms/bekleyen` cevabındaki
  `ad_sifreli`'yi tarayıcıda çözer ve `POST /api/yaghane/sms/gonder` isteğine `ad` alanıyla ekler; Worker metni
  `"<Fabrika kısa adı>: Sayın <Ad Soyad>, <gg.aa.yyyy> tarihinde toplam <net kg> kg hammaddeniz kabul edilmiştir. Üretiminiz tamamlanınca bilgilendirme yapılacaktır. Sıra no <n>, kod <kod>. Takip: <link>"`
  olarak kurar, sağlayıcıya iletir ve `ad`'ı D1'e, olay kaydına veya hata bildirimine **yazmaz**. Köprü modunda (`SMS_KOPRU_URL`) `"Sayın"` kısmı atlanır.
  Ad > 40 karakterde kısaltılır; önizlemede TR GSM 155/149 sayfa sayısı gösterilir.
- **Yetki (K6 + YD1 + YD9 C8):** `ofis` ve `kantar` cihazları `/api/yaghane/kabul*` uçlarını kullanabilir; `havuz`, `dolum`, `tv` → `403 CIHAZ_YASAK`;
  `havuzcu` → `403 YETKI_YOK`; destek oturumu → `403 DESTEK_YASAK`. `kabul_acik` ve `box_dara_kg` YD1 kısıtlı ayar listesindedir (`yonetim_patron = 1` ise yalnız patron).
- **Görünüm, 58 mm etiket ve rapor:** Canlı sıra/Bitenler/Teslim ve `/kokpit` satırlarında plaka, kap × adet, tartılan/dara/net, geldiği yer,
  getirilen bidon ve aynı araçtaki diğer parça sayısı görünür. 58 mm etikette kap × adet · net kg ve varsa `"Bidon eksik ~N lt"` basılır;
  geldiği yer etikete yazılmaz. Raporlar'da `"Geldiği yere göre"` tablosu tarayıcıda çözülen `yer_satirlari`'ndan hesaplanır.
- **Testler:** `tests/sira_worker/kabul.mjs`, `tests/sira_web/kabul.mjs`, `tests/sira_e2e/e2e_yd12.mjs` (yazıldı, denetçi çalıştırır). Web sürümü `zs-41`.

### Kantar istasyon ekranı ve menü kilidi (YD12.1)

Amaç: `kantar` rolündeki tablette ofis panelinin tamamı yerine tek işe odaklı, büyük dokunma hedefli (≥ 56 px) istasyon ekranını
(K1–K5) açmak ve `kantar` / `havuz` / `dolum` rollerinde eski ve yeni (v6) görünümdeki menü kilidi açığını DOM düzeyinde kapatmak.
Sunucu göçü veya yeni uç yoktur; YD12'nin mevcut `/api/yaghane/kabul*` ve `/api/yaghane/sira/:id/tartim` uçları kullanılır.

- **Hasat kuralı (`kantarIstasyonAcikMi`):** İstasyon ekranı (`web/sira/yaghane/js/kantarIstasyon.js`, `kantarIstasyonHesap.js`,
  `kantar-istasyon.css`) **yalnız** iki koşul birlikteyken açılır: `cihaz.rol === "kantar"` VE `ayar.kabul.acik === true`.
  Kabul akışı kapalıyken kantar cihazı bugünkü kantar ekranını görür; ofis, patron, havuz ve dolum ekranları değişmez (tek istisna S7 kilit düzeltmesidir).
- **Tek sayfa durum makinesi (K1–K5, sayfa yenilemesiz, 800×1280 dikey / yatayda ≤ 900 px ortalanmış):**
  - **K1 (Ana ekran):** ≥ 96 px canlı kilo, `"Traktör geldi"` (`→ K2`), `"Transit geldi"` (`→ K3_PLAKA`), `"Boş araç · dara al"` + sayı rozeti (`→ K4`),
    en eski üstte `BEKLEYENLER` (`isim_bekliyor`, `transit_acik`, `dara_bekliyor`) ve gün özeti.
  - **K2 (Traktör / dökme):** plaka hafızası çipleri (≤ 3, son kullanılan önce), `"Geçen sefer: <ad> · <köy>"`, brüt kilo + kantar bağlı değilse
    kendiliğinden açılan rakam tuşları; `"İsmi şimdi gir"` hemen `POST /api/yaghane/kabul` açıp K3'e geçer (sıra adaleti için geliş saati mühürlenir),
    `"İsim sonra · sıraya al"` K5'te `"İsim bekliyor"` özeti gösterir.
  - **K3 (Mal sahibi formu):** eski müşteri önerileri (`"Ad · Köy"`, ≤ 3), telefon + SMS onay kutusu (`sms_acik = 0` iken gizli),
    son köy çipleri (≤ 3) + `"+ Başka"`, Transit'te kap türü (`Box`/`Çuval`/`Kasa`/`Dökme`) + adet `−`/`+`, küçük kantar kilosu + box dara satırı
    (`dara ≥ tartılan` engeli), bidon çipleri + eksik yağ uyarısı, üstte bu araçta kaydedilenlerin çipleri, `"Kaydet · sonraki mal sahibi"` ve
    `"Kaydet · araç bitti"`. 58 mm etiket (`etiketYazdir`) basılır.
  - **K4 (Boş araç · dara al):** bekleyen araç listesi (`sira` açık tartımlar + darasız `isim_bekliyor` dökme kabuller), dara kilosu,
    Brüt / Dara / Net üçlüsü (`dara ≥ brüt` ise `"Darayı onayla"` kapalı + uyarı), `"sıraya alınır"` ifadeli SMS bilgisi.
  - **K5 (Kaydedildi):** tek mal sahibinde büyük sıra numarası, çoklu mal sahipli Transit'te araçtaki bütün mal sahiplerinin listesi
    (`sıra no · ad · net kg`, `"Etiketi tekrar bas"` son kaydedilenin etiketini basar); kantar cihazı SMS'i yalnız kuyruğa alabildiği için
    yeşil `"✓ SMS sıraya alındı"` (asla `"SMS gönderildi"` değil) veya turuncu neden (`"SMS kapalı"` / `"sağlayıcı hazır değil"` / `"telefon yok"`);
    5 sn sonra kendiliğinden K1'e dönüş (dokunuş/tuşla durur).
- **Kilo kaynağı soyutlaması (S2, `kantarPanel.js`):** Canlı kilo ve bağlantı durumu tek kapıdan okunur:
  `kiloOku()`, `kiloDinle(cb)`, `kantarBaglan()`, `kiloKaynagiBagla(kopru)` (`window.__zeytinKantar`). Web Serial desteklenmeyen
  Android Chrome tablette `"Kantar bağlı değil · elle giriş"` gösterilir ve rakam tuşları kendiliğinden açılır; APK 1.7'de USB-OTG/Bluetooth
  köprüsü yalnız `kiloKaynagiBagla` üzerinden bağlanacaktır.
- **S7 menü kilidi ve 403 temizliği:** Eski `cihaz.css` gerçek DOM'da olmayan hayalet seçicileri hedefliyordu ve `panel.js` / `panel-menu.js`
  kilitli cihaz rollerinde menü/v6 kabuğunu yine de DOM'a kuruyordu. `cihazDomKilitle(rol, doc)` (`cihazEkran.js`), `kantarKabuguKur` (`panel.js`),
  `gorunurOgeler`/`sayfaCoz` (`panel-menu.js`), `gorunum.js`, `ofis.js` ve `havuzcu.js` / `istasyon.js` ile `kantar`, `havuz` ve `dolum` rollerinde
  yasaklı menü ve ofis düğmeleri DOM'a hiç eklenmez (varsa fiziksel kaldırılır) ve tüm DOM başvuruları null korumalıdır. Ayrıca `kasa.js`
  (`kasaHazirMi` / `ureticiHazirMi`) ve `sms.js` kantar cihazında 403 veren `GET /cari`, `GET /sms`, `GET /sms/bekleyen` çağrılarını atlar.
- **KVKK / Sıfır Bilgi (S3):** Plaka, eski müşteri ve köy önerileri (≤ 3 çip) yalnız tarayıcıda çözülmüş yerel bellekten üretilir;
  sunucuya düz metin arama gitmez.
- **Testler:** `tests/sira_web/kantar_istasyon.mjs` (Hasat kuralı, S7, S2, E1/E2/E3 ve K1–K5 etkileşimli akış),
  `tests/sira_e2e/e2e_yd12_1.mjs` (yazıldı, denetçide koşulacak). Web sürümü `zs-42`.

### Kayıtlı araçlar, tek "Araç geldi" ve parçalı fark tartımı (YD14)

Amaç: sık gelen araçları (ve fabrikanın kendi toplama araçlarını) şifreli olarak kaydetmek, kantar istasyonunda tek büyük
`"Araç geldi"` girişine geçmek ve parçalı malda art arda iki araç tartımının farkıyla (**fark tartımı**) kilo hesaplamayı
küçük kantarla birlikte desteklemek.

- **Göç (`cloud/zeytin-sira/goc-arac.sql`):** salt eklemeli ve %100 tekrar çalıştırmaya dayanıklıdır (yalnız
  `CREATE TABLE/INDEX IF NOT EXISTS`; `ALTER TABLE` yok; yalnız `yaghane(id)` yabancı anahtarı — D1 hepsi-ya-hiç):
  - `arac(id, yaghane_id, veri_sifreli, anahtar_izi, olusturma, guncelleme)` — kalıcıdır; saatlik temizlik silmez, yalnız ofis/patron siler.
  - `kabul_tartim(id, yaghane_id, kabul_id, sira_id, sira_no, onceki_kg, yeni_kg, fark_kg, yontem, tartim_kaynak, zaman)` — yalnız isimsiz
    kilolar ve yöntem (`fark | kucuk_kantar | kayitli_bos`); 90 günde temizlikte silinir.
  - `kabul_meta(kabul_id, yaghane_id, arac_turu_sifreli, olusturma)` — kayıtsız aracın şifreli türü; 24 saatte `NULL`, 90 günde silinir.
  - Göç yoksa (`sema.mjs` → `gocAracVar`): `/gun` → `ayar.arac = { goc: false }`, tüm `/api/yaghane/arac*` uçları `503 GOC_GEREKLI` döner.
- **Şifreleme (`anahtar.js`):**
  - Araç anahtarı: `HKDF-SHA256(sır, "zeytin-sira", "zeytin-sira/arac/" + kısa ad)` → AES-GCM-256 (dışarı aktarılamaz).
  - Kayıtlı araç (`arac.veri_sifreli`): AAD `"zeytin-sira-arac|" + kısa ad`, tek JSON nesnesi
    `{ v: 1, plaka, tur, gelis_sekli, fabrika_araci, bos_kg, not }` (≤ 1000 bayt düz / ≤ 1500 karakter şifreli, taze 12 bayt IV).
  - Kayıtsız araç türü (`kabul_meta.arac_turu_sifreli`): ayrı AAD `"zeytin-sira-arac-tur|" + kısa ad` (≤ 30 karakter / 60 bayt).
  - Plaka eşleştirme yalnız tarayıcıda çözülmüş listeden yapılır; sunucuya plaka araması gitmez.
- **Uçlar ve yetki (`src/arac.mjs`, `src/cihaz.mjs`, `src/kabul.mjs`):**
  - `GET /api/yaghane/arac`, `POST /api/yaghane/arac`: ofis, patron (`yonetim_patron = 1` iken de günlük iş), `ofis` cihazı ve `kantar` cihazı (`"Bu aracı kaydet"`).
  - `PUT /api/yaghane/arac/:id`, `DELETE /api/yaghane/arac/:id`: yalnız ofis, patron ve `ofis` cihazı; `kantar` cihazı `403 CIHAZ_YASAK`.
  - `POST /api/yaghane/arac/:id/bos-agirlik`: ofis, patron, `ofis` ve `kantar` cihazı (kantarın yalnız boş ağırlığı ±%3 onayından sonra güncellemesi için dar uç; K7 `X-Anahtar-Izi` + `op_id`).
  - `havuz` / `dolum` / `tv` → `403 CIHAZ_YASAK`; `havuzcu` → `403 YETKI_YOK`; destek oturumu (YD9 C8) → `403 DESTEK_YASAK`.
  - Mevcut kabul uçları geriye dönük uyumlu genişletildi: `POST /kabul` (`arac_turu_sifreli`), `POST /kabul/:id/parca` (`tartim_yontemi`, `onceki_kg`, `yeni_kg` + `kabul_tartim`), `POST /kabul/:id/kapat` (`dara_kg`).
- **Ofis kartı (`js/aracPanel.js`):** Ayarlar ve tarife sayfasında `#arac-ayar-kart` (eski görünümde `#arac-ayar-kart-eski`). Göç uygulandıysa
  kabul akışı kapalıyken de görünür (sezon öncesi giriş). Anahtar yoksa `"Fabrika anahtarı gerekli"` gösterir; destek oturumunda gizli ve
  `/arac` isteği atılmaz; kantar cihazında S7 kilidiyle DOM'dan kaldırılır.
- **Kantar istasyonu (`js/kantarIstasyon.js`, `js/aracHesap.js`, `kantar-istasyon.css`):**
  - **K1:** Tek büyük `"Araç geldi"` düğmesi; Bekleyenler'de gerçek araç türü (`"Fabrika transiti · 45 ABC 467"`, `"Kamyon · 09 KMY 88"`);
    0 parçalı açık araçlarda satır içi onaylı `"Aracı iptal et"` (D1).
  - **K_PLAKA:** Plaka önerileri (kayıtlı araçlar önce; D3 yazılan plaka öneride tekrarlanmaz). D2: açık kabul/dara bekleyen plaka yeni
    kabul açmadan mevcut kabule/K4'e yönlenir. Kayıtlı araçta kart + otomatik akış (`"Değiştir"` ile bu seferlik değiştirilebilir);
    kayıtsızda Dökme/Parçalı + tür çipleri (`Elle yaz` dahil) + `"☐ Bu aracı kaydet"`. Dökmede plaka isteğe bağlı, parçalıda zorunlu.
  - **K2:** Ortak ilk tartım (dökme brüt veya parçalı ilk dolu tartım). Parçalıda ikincil `"Aracı tartmadan küçük kantara geç"` bağlantısı
    (büyük kantarı olmayan fabrikalar için).
  - **K3:** Parçalıda üst şerit (`"Araç şu an X kg · Araçta kalan mal ~Y kg"`), iki yöntem (`"Aracı tart"` varsayılan / `"Küçük kantar"`),
    kayıtlı boş ağırlık varsa son kişi için `"Kayıtlı boş ağırlığı kullan"` (varsayılan kapalı), 0 parçada `"Aracı iptal et"` (D1).
    Doğrulamalar: yeni > önceki engel, fark ≤ 0 engel, box darası ≥ fark engel; tutarsızlık uyarısı eşiği `max(20 kg, araç farkının %1'i)`
    (engellemez, onay ister).
  - **K4 & K5:** Kayıtlı araç boş tartıldığında (parçalı son parça gerçek tartım veya K4 dökme dara) ölçülen boş ağırlık kayıtlıdan
    ±%3'ten fazla farklıysa K5'te `"Boş ağırlığı güncelle?"` sorulur (`POST /arac/:id/bos-agirlik`); soru açıkken 5 sn otomatik dönüş bekler.
- **Testler:** `tests/sira_worker/arac.mjs`, `tests/sira_worker/arac_dokum.mjs`, `tests/sira_web/arac.mjs`, `tests/sira_web/kantar_istasyon.mjs`,
  `tests/sira_e2e/e2e_yd14.mjs`. Web sürümü `zs-46`.

### İz kaydı, ortak cihaz nöbeti ve 10 dk kendi kaydını düzeltme (YD15)

Amaç: her kritik işlemde "kim yaptı" bilgisini cihaz (`cihaz_id`) ve ortak cihazda aktif personel nöbetiyle
(`personel_id`) kaydetmek; kantar görevlisinin kendi kaydını 10 dakika içinde düzeltebilmesini sağlamak; ortak
tabletlerde QR kart / 4 haneli kart koduyla hızlı nöbet akışı sunmak ve patron / yetkili ofis için "İz kaydı"
ekranını açmak.

- **Göç (`cloud/zeytin-sira/goc-iz.sql`):** D1 hepsi-ya-hiç kurallarına uyar:
  - Yeni sütunlar: `cihaz.ortak`, `sira.olusturma` (`gelis` geliş sırasıdır, 10 dk penceresi `olusturma`'ya bakar),
    `sira.olusturan_cihaz_id`, `sira.olusturan_personel_id`, `sira.duzeltme_no` (`INTEGER NOT NULL DEFAULT 0`),
    `kabul.olusturan_cihaz_id`, `kabul.olusturan_personel_id`.
  - Yeni tablolar: `personel` (kalıcı; yalnız `ad_sifreli`, `gorev_sifreli`, `anahtar_izi`, `aktif`),
    `personel_kart` (`kart_ozet` SHA-256 + fabrika içi benzersiz 4 haneli `kisa_kod`, iptal edilenler 90 günde silinir),
    `nobet` (cihaz + personel nöbet oturumları, 90 günde silinir).
  - `olay` tablosu güvenli `olay_yeni` + satır sayısı denetimi (`goc_iz_denetim` — önce/sonra sayılar eşleşmezse
    hata verir) deseniyle 14 sütuna (`cihaz_id`, `personel_id`, `kabul_id`) ve 28 koda çıkarılır. Yeni 9 kod:
    `KABUL_ACILDI`, `PARCA_KAYDEDILDI`, `DARA_ALINDI`, `KABUL_IPTAL`, `KAYIT_DUZELTILDI`, `ARAC_EKLENDI`,
    `ARAC_SILINDI`, `NOBET_BASLADI`, `NOBET_BITTI`.
  - Göç yoksa (`sema.mjs` → `gocIzVar`): `/gun` → `ayar.iz = { goc: false }`, yeni uçlar `503 GOC_GEREKLI` döner,
    eski uçlar bozulmadan çalışır.
- **Şifreleme ve gizlilik (KVKK / Sıfır Bilgi):**
  - Personel anahtarı: `HKDF-SHA256(sır, "zeytin-sira", "zeytin-sira/personel/" + kısa ad)` → AES-GCM-256 (`anahtar.js`).
  - `personel.ad_sifreli` (AAD `"zeytin-sira-personel-ad|" + kısa ad`, ≤ 40 karakter / 60 bayt) ve
    `personel.gorev_sifreli` (AAD `"zeytin-sira-personel-gorev|" + kısa ad`, ≤ 80 karakter / 120 bayt).
  - QR kart içeriği yalnız `"zd-kart:1:<43krk belirtec>"` taşır; kart QR'ında ad, telefon veya fabrika anahtarı yoktur.
    Belirteç sunucuda saklanmaz (yalnız SHA-256 `kart_ozet`), loga/URL'ye/hata bildirimine (`hata.mjs` + `hataBildir.js`)
    yazılmaz.
  - **Cihaz adı gizlilik notu (`cihaz.ad`):** `cihaz.ad` alanı YD11'den beri sunucuda düz metindir. Fabrika kısa kodlar
    ("Kantar 1", "Havuz 2") yerine çalışan adı ("İbrahim") yazarsa bu ad sunucuda düz görünür; arayüzde kısa cihaz adı
    önerilir ve kişisel bilgi taşımaması beklenir.
- **Yetki ve nöbet kuralları (`src/iz.mjs`, `src/cihaz.mjs`, `src/api.mjs`):**
  - `GET/POST/PUT/DELETE /api/yaghane/personel*`, `POST /api/yaghane/personel/:id/kart-yenile`,
    `PUT /api/yaghane/cihazlar/:id/ortak`, `GET /api/yaghane/iz`: ofis + patron (`yonetimGerekli` — `yonetim_patron = 1`
    iken yalnız patron); tüm cihazlar `403 CIHAZ_YASAK`, havuzcu `403 YETKI_YOK`, destek `403 DESTEK_YASAK`.
  - `GET /api/yaghane/nobet`, `POST /api/yaghane/nobet/(baslat|bitir)`: yalnız ortak işaretli cihaz
    (`ofis`/`kantar`/`havuz`/`dolum`); kişisel cihaz `409 ORTAK_CIHAZ_DEGIL`, TV `403 CIHAZ_YASAK`.
  - Anahtarsız ortak `havuz` cihazı isim listesi almaz (`personeller: []`), yalnız QR ya da kart üstündeki 4 haneli
    `kisa_kod` ile (10 dk'da 15 deneme hız sınırı) nöbet açar; üst çubukta `"Nöbet açık · Bitir"` gösterir.
  - **Nöbetsiz yazma kuralı (Karar 5):** Ortak işaretli `kantar`/`ofis` cihazında aktif nöbet yokken çevrimiçi yazmalar
    `409 NOBET_GEREKLI` döner. Ortak `havuz`/`dolum` cihazında çevrimdışı kuyruktan nöbet bittikten sonra ulaşan istekler
    iş kaybını önlemek için reddedilmez; yalnız `cihaz_id` (`personel_id = NULL`) ile kabul edilir ve olayın `islem`
    alanına `'nobetsiz'` yazılır.
  - Nöbet süresi: 12 saat ya da yağhane gün başı (varsayılan `05:00`) — hangisi önce gelirse o an kendiliğinden kapanır.
  - Pasif (`aktif = 0`) yeni nöbeti engeller ve mevcut nöbeti kapatır ama geçmiş izlerde personel adını korur; Sil
    (`DELETE`) `personel` ve `personel_kart` satırlarını kalıcı siler, geçmiş izlerde `"Silinmiş personel"` görünür.
- **10 dakikalık kendi kaydını düzeltme ve ofis etiket kuyruğu (`src/api.mjs`, `kantarIstasyon.js`, `etiketKuyrugu.js`):**
  - Kantar cihazı yalnız kendi oluşturduğu (`olusturan_cihaz_id`, ortak cihazda ayrıca `olusturan_personel_id`),
    `durum = 'sirada'` ve `olusturma + 10 dk > şimdi` olan kayıtları düzeltebilir; süresi dolunca `403 DUZELTME_SURESI_DOLDU`,
    başka cihaz `403 BASKA_CIHAZ`, başka nöbet `403 BASKA_PERSONEL`, sıradan çıkmışsa `409 CAKISMA`. Ofis/patron süresizdir.
  - Her düzeltmede `sira.duzeltme_no` `+1` artar ve `/gun` satırında döner. Kantar tableti etiket basmaz (YD12.1);
    `K_DUZELT` sonrası K5'te `"Etiket ofiste yeniden basılacak"` yazar. Ofisteki `etiketKuyrugu.js` basım anahtarını
    `kod + ":" + duzeltme_no` tuttuğundan düzeltilen kayıt ofisin `"Basılacak etiketler"` listesine kendiliğinden geri düşer.
  - SMS daha önce `GONDERILDI` durumundaysa telefon/SMS değiştirilmez, yeni SMS atılmaz ve `KAYIT_DUZELTILDI` olayı
    `islem`'de `'sms'` bayrağıyla yazılır.
- **Android uyumu (Karar 1):** `/api/yaghane/olaylar` ve `okunmamis` yalnız kritik uyarıları ve SMS gönderilmişken
  yapılan `KAYIT_DUZELTILDI` olaylarını döner (9 sütunlu JSON şeması birebir korunur); 28 kodun tamamı yalnız ofis
  panelindeki `GET /api/yaghane/iz` ekranında görünür. Android uygulaması değişmedi.
- **Testler:** `tests/sira_worker/iz.mjs`, `tests/sira_worker/iz_dokum.mjs`, `tests/sira_worker/destek.mjs` (C8),
  `tests/sira_web/iz.mjs`, `tests/sira_e2e/e2e_yd15.mjs`. Web sürümü `zs-47`.

## Yağcı istasyonu (YD16)

**Amaç:** Dolum cihazında (`cihaz.rol === "dolum"`) kabul akışı açıkken (`kabul_acik = 1`) yağcının tank sayacını,
bidon kırılımını ve fabrikadan verdiği teneke/bidon adedini tek odaklı Y1–Y5 ekranında girmesi; ofis etiket kuyruğuna
kap başına adsız yağ etiketi düşmesi; teslim ekranında teneke/bidon adedinin hazır gelmesi; TV'de 60 saniyelik adsız
çağrı kutusu ve kabul açıkken litreli `SIKIM_BITTI` SMS'i.

- **Hasat kuralı:** `kabul_acik = 0` iken veya normal havuzcu / havuz cihazında hiçbir şey değişmez; mevcut YD3 Dolum
  ekranı (`istasyon.js`) olduğu gibi çalışır. `havuzcu.html`, `ofis.html` gövdesi ve `tv.html` değiştirilmez.
- **Göç (`cloud/zeytin-sira/goc-dolum.sql`):**
  - Yeni sütunlar: `yaghane.yesil_bidon_lt` (`INTEGER NOT NULL DEFAULT 55 CHECK (BETWEEN 1 AND 250)`),
    `yaghane.skt_ay` (`INTEGER NOT NULL DEFAULT 12 CHECK (BETWEEN 1 AND 36)`).
  - Yeni tablo: `sira_dolum` (`sira_id PRIMARY KEY REFERENCES sira(id) ON DELETE CASCADE`, `yaghane_id`, `tank_lt`,
    `bidon_lt`, `dolu_adet`, `yarim_lt`, `teneke16_adet`, `bidon5_adet`, `fark_lt`, `fark_onaylandi`, `cihaz_id`,
    `personel_id`, `zaman`). Kişisel veri yoktur; 90 gün temizliğinde (`temizlik.mjs`) `sira` ile birlikte silinir.
  - `olay` tablosu güvenli `olay_yeni` + satır sayısı bekçisi (`goc_dolum_denetim`) ile 28'den 30 koda çıkarılır:
    `+YAG_GIRILDI`, `+YAG_DUZELTILDI`. Android `/api/yaghane/olaylar` uyumu korunur (`UYARI_OLAY_KOSULU` bu iki kodu
    uyarı saymaz; ofisteki `GET /api/yaghane/iz` tamamını gösterir).
  - Göçsüz uyum (`sema.mjs` → `gocDolumVar`): göç uygulanmadan `/gun` → `ayar.dolum.goc = false`, `bitti`/`yag`
    isteklerindeki `dolum` alanı yok sayılır, `PUT /ayar` ile `yesil_bidon_lt`/`skt_ay` `503 GOC_GEREKLI` döner.
- **Kırılım, tank farkı ve 10 dk düzeltme (`src/dolum.mjs`, `src/api.mjs`):**
  - `tank_lt = yag_kg <= sira.kg`, `dolu_adet` / `teneke16_adet` / `bidon5_adet` 0–200, `yarim_lt` 0–1000, `bidon_lt` 1–250.
  - Sunucu `fark_lt = tank_lt - (dolu_adet × bidon_lt + yarim_lt + teneke16_adet × 16 + bidon5_adet × 5)` değerini kendisi
    hesaplar (istemcinin gönderdiği `fark_lt` yok sayılır). Kırılımın tamamı 0 ise yalnız tank yazılır (`fark_lt = 0`).
  - Eşik `max(2 lt, tank × %1)` aşılırsa `fark_onaylandi: 1` zorunludur; yoksa `400 FARK_ONAY_GEREKLI` döner.
  - Dolum cihazı kendi girdiği (ortak cihazda kendi nöbetinin girdiği) kaydı `bitis + 10 dk` içinde `/yag` ile
    düzeltebilir; süre dolunca `403 DUZELTME_SURESI_DOLDU`, başka cihaz `403 BASKA_CIHAZ`, başka personel
    `403 BASKA_PERSONEL`. Ofis/patron süresizdir.
  - Çevrimdışı kuyrukta `bitti`/`yag` isteği `400 FARK_ONAY_GEREKLI` veya `403 DUZELTME_SURESI_DOLDU` alırsa sessizce
    düşmez; `#yagci-istasyon` üstünde görünür hata kartı ve yeniden deneme eylemi (`Tank doğru · yeniden gönder` /
    `Yeniden dene`) gösterilir.
- **Sıfır fiyat ilkesi ve yetkiler (`src/dolum.mjs`, `src/yetki.mjs`, `src/destek.mjs`):**
  - Dolum cihazına giden hiçbir JSON yanıtında (`GET /gun`, `POST /bitti`, `POST /yag`, `GET /nobet`) `teneke16_kurus`,
    `bidon5_kurus` veya `ucret_kg` alanları bulunmaz (`dolumFiyatTemizle`). Y3 yalnız `ayar.dolum.teneke16_var` ve
    `bidon5_var` bayraklarını kullanır.
  - `yesil_bidon_lt` ve `skt_ay` alanları `KISITLI_AYAR_ALANLARI` içindedir (`yonetim_patron = 1` iken yalnız patron);
    cihazlar `403 CIHAZ_YASAK`, havuzcu `403 YETKI_YOK`, destek oturumu `403 DESTEK_YASAK`. Destek oturumunun gövdesiz
    `bitti` yetkisi değişmez; `dolum` nesneli `bitti` ve `yag` yasaktır.
- **Litreli `SIKIM_BITTI` SMS (`src/sms.mjs`, `sms.js`, `yagciHesap.js`):**
  - `kabul_acik = 1` iken: `<Fabrika>: Sayın <Ad Soyad>, <zeytin kg> kg zeytininizden <yağ lt> lt yağ çıktı. Ofise geçebilirsiniz. Kod <kod>.`
  - Ad yalnız ofis sekmesinden gönderim anında bellekte (RAM) iletilir, D1'e yazılmaz; `SMS_KOPRU_URL` köprü modunda
    hitap atlanır. 2 SMS sayfası sınırı `smsSayfaSayisi(metin).sayfa <= 2` ile denetlenir; aşarsa ad kısaltılır.
  - `GONDERILDI` sonrası `/yag` düzeltmesi ikinci SMS atmaz; gönderilmeden düzeltildiyse yeni litre ile gider.
- **TV çağrısı, bidon etiketi ve ofis ön doldurma:**
  - `tv.js` (varsayılan TV ve v6): biten sıraları `bitis` zamanına göre 60 sn büyük `#tv-cagri` kutusunda
    (`"Yağınız çıktı · <sira_no> · Ofise geçebilirsiniz"`, adsız) art arda gösterir.
  - `etiketKuyrugu.js` + `fis.js`: her kap ofis kuyruğunda ayrı `"Yağ etiketi"` satırı (`<kod>:yag:<kap_no>`, kantar
    anahtarıyla çakışmaz); 58 mm termal ve A4 kesilebilir baskı; QR yalnız `ZD:P-<GGAAYY>-<sira_no>`, müşteri adı asla
    basılmaz.
  - `cari.js` (`varsayilanDagitim`) + `kasa.js`: ofis teslim ekranında `teneke16_adet` ve `bidon5_adet` hazır gelir.
- **Testler:** `tests/sira_worker/dolum.mjs`, `tests/sira_web/yagci.mjs`, `tests/sira_e2e/e2e_yd16.mjs`. Web sürümü `zs-48` (`zs-49` düzeltme).

### Fabrikadan verilen yeşil bidon (YD16.1)

**Amaç:** Üreticinin getirdiğinden fazla yeşil bidon dolduğunda (örn. 6 getirilen, 7 kap doldu) yağcının fabrikanın
verdiği yeşil bidon adedini tek dokunuşla işaretlemesi ve ofis teslim ekranında bunun `"Yeşil bidon · N adet"`
ambalaj/ücret satırı olarak hazır gelmesi.

- **Göç (`cloud/zeytin-sira/goc-dolum-2.sql`, `goc-dolum.sql` sonrası):** tablo kopyalama yok; yalnız iki `ALTER TABLE`:
  - `yaghane.bidon_yesil_kurus` (`INTEGER CHECK (IS NULL OR BETWEEN 0 AND 10000000)` — boş = verilmiyor, 0–100.000 TL).
  - `sira_dolum.yesil_fabrika_adet` (`INTEGER NOT NULL DEFAULT 0 CHECK (BETWEEN 0 AND 200)`).
  - Göçsüz uyum (`sema.mjs` → `gocDolum2Var`): göç uygulanmadan `yesil_fabrika_adet` yok sayılır, `PUT /ayar` ile
    `bidon_yesil_kurus` `503 GOC_GEREKLI` döner, YD16 davranışı aynen kalır.
- **Sunucu kuralı ve yetki (`src/dolum.mjs`, `src/yetki.mjs`, `src/destek.mjs`):**
  - `yesil_fabrika_adet <= dolu_adet + (yarim_lt > 0 ? 1 : 0)` (aşarsa `400 GECERSIZ_ISTEK`). Kırılım toplamı ve tank
    farkı (`fark_lt`) değişmez çünkü fabrika yeşil bidonları zaten dolu/yarım kaplar içinde sayılır.
  - Sıfır fiyat ilkesi: `dolumCevabindanFiyatSil` `bidon_yesil_kurus` alanını da siler; dolum cihazı `/gun` içinde
    yalnız `ayar.dolum.bidon_yesil_var` (boolean) görür.
  - `bidon_yesil_kurus` `KISITLI_AYAR_ALANLARI` içindedir (`yonetim_patron = 1` iken yalnız patron); destek oturumu
    hem sunucuda (`destekGovdeDenetle`) hem istemcide (`destekGorunum.js`) `403 DESTEK_YASAK` alır.
- **Yağcı ekranı (`yagciHesap.js`, `yagciIstasyon.js`):**
  - Y2 otomatik soru: `bidon_adet > 0` ve `dolu_adet + (yarım > 0 ? 1 : 0) > bidon_adet` ise kırılım kartının altında
    `"Çiftçi <G> bidon getirmiş, <K> kap doldu. <F> bidon fabrikadan mı verildi?"` `[Evet, fabrikadan]` `[Hayır, çiftçinin]`
    çıkar (fiyat ayarı boşken de çıkar; o durumda Y4'te `"fiyat ayarlı değil, ofis elle girer"` notu görünür).
  - Y3: `"55 lt yeşil bidon (fabrikadan)"` − / + (üst sınır `dolu + (yarım > 0 ? 1 : 0)`); yalnız `bidon_yesil_var`
    ya da otomatik soru `"Evet"` ise görünür. Y4/Y5 özetlerine aktarılır; bidon etiketi sayısı değişmez.
- **Ofis teslim (`cari.js`, `kasa.js`, `dolumAyar.js`):**
  - Ayarlar › `#dolum-ayar-kart` içinde `"Yeşil bidon fiyatı (TL; boş = verilmiyor)"` kutusu (`goc2` varken).
  - Sıkım sonucu kartında (`sonucKarti`) `"Fabrikadan: N × <lt> lt yeşil bidon"` notu görünür.
  - Teslim ekranında yeşil bidon yalnız ambalaj/ücret satırıdır (teslim edilecek yağ litresinden düşülmez); `cari_hareket`
    içinde şifreli `{ tur: "TENEKE", kap: "bidon_yesil", adet: N, tutar_kurus, aciklama: "Yeşil bidon · N adet" }` olarak
    yazılır (`cari_hareket` tablosunda `kap` sütunu / CHECK kısıtı yoktur). Fiyat boşsa tutar kutusu boş gelir, ofis
    geçerli bir tutar (ücretsizse `0`) yazana ya da adedi `0` yapana kadar teslim kaydedilmez.
  - **Sonraya bırakılan:** `ambalaj_hareket.tur CHECK (tur IN ('TENEKE16', 'BIDON5', 'DIGER'))` kısıtı tablo kopyalamalı
    göç gerektirdiğinden yeşil bidon stok düşümü bu iş emrinde yapılmadı, sonraya bırakıldı.
- **Hasat kuralı & sürüm:** Fiyat boş, getirilen bilgisi yok ve işaretlenmemişse tüm ekranlar YD16 ile aynıdır. Web sürümü `zs-50`.

### Pilot öncesi düzeltmeler (YD17, 20 Aralık 2026)

19 Aralık 2026 pilot denemesinde bulunan beş hata. Kullanıcının gördüğü davranış yalnız bu maddelerde değişir. Web sürümü `zs-51`.

- **M1 — Ödemeli kayıtta kilo düzeltmesi:**
  - Cari satırı (geri alınmamış `cari_hareket`, `sira_id` ile) olan sırada kilo değişirse eski satırlar değişmez/silinmez; fark
    ayrı bir şifreli `DUZELTME` satırı olarak yazılır (`kilo_duzeltme: true`, `kg_eski`, `kg_yeni`, `kg_fark`, `sebep`; artışta
    `B` borç, azalışta `A` alacak; `ters_id` yok, kasa satırı yok). Fark tarayıcıda hesaplanır: sıranın sıkım ücreti (SIKIM +
    önceki kilo düzeltmeleri) kiloyla orantılı ölçeklenir (`cari.js` → `kiloDuzeltmeHesabi`); teneke kiloya bağlı değildir.
  - Satır `POST /sira/:id/duzelt` gövdesinde `cari_duzeltme {op_id, uretici_id, veri_sifreli}` olarak gelir ve kilo ile AYNI
    `db.batch`'te yazılır; `CARI_DUZELTME` olayı düşer. Üretici sıranın cari satırlarındaki üretici olmalı.
  - Cari satırı varken kiloyu değiştiren ve düzeltme satırı taşımayan `/duzelt`, `/tartim`, `/parca` istekleri 409
    `CARI_DUZELTME_GEREKLI` alır, hiçbir şey yazılmaz (`src/kiloCari.mjs`). Kilo değişmiyorsa bugünkü davranış.
  - Sebep: "Yazım hatası" / "Yeniden tartıldı" / "Diğer" (+ kısa metin). Ofis formunda her kilo değişikliğinde zorunlu;
    kantar istasyonunda yok (sunucu zorunlu tutmaz). Tarayıcıda veri anahtarıyla şifrelenir (tablo `olay`, op
    `sebep:<sira_id>`, içerik `{sira_id, kod, not?}`) ve `KAYIT_DUZELTILDI` olayının `sebep_sifreli` sütununa yazılır
    (`goc-duzeltme-sebep.sql`; göç yoksa yok sayılır). İz kaydı ekranı çözer.
  - Form: tartılmış satırda brüt ve dara (net = brüt − dara) düzeltilir; ödemeli kayıtta önce onay ("Ücret 2.400 → 2.640 TL.
    +240 TL müşterinin carisine borç yazılacak."), Kaydet'e basınca hemen "Kaydediliyor…". Cari yalnız yeni görünümde ve
    kasa açıkken yüklenir; eski görünümde ödemeli kaydın kilosu 409 ile korunur ve yeni görünüme yönlendirilir.
- **M2 — Bayat liste, çift dokunuş ve duraklama:**
  - Panelin bağlantı durumu `navigator.onLine`'a değil son BAŞARILI `/gun` okumasına bağlıdır (`js/tazelik.js`). Okuma
    30 sn'den eskiyse ofiste `#baglanti-bant` (JS'te `#durakla-bant`'ın arkasına kurulur; eski görünümün `ofis.html` gövdesi
    değişmez), sahada rozet "Bağlantı yok · son güncelleme SS:DD" yazar; Başlat / Bitti pasif olur ve nedeni yazılır. Okuma
    gelince kendiliğinden düzelir. `/gun` isteği 10 sn'de kesilir (`api(..., { zamanAsimiMs })`); yenileme döngüsü hata
    olsa da sürer.
  - Başlat / Bitti'den sonra hat düğmeleri 1,5 sn kilitlidir (gönderirken ve cevap gelince yeniden); sahada istek sürerken
    düğme kilit dolsa da açılmaz. Yeniden çizilen listede sıradakinin düğmesi parmağın altına gelse de ikinci kişi başlamaz.
  - Panel hattı boş görüyorsa `/baslat` gövdesine `hat_bos: true` koyar; sunucu o anda işlenen varsa başlatmayı uygulamaz
    (koşul aynı `UPDATE` içinde) ve 409 `HAT_DOLU` döner ("Hatta işlenen var, liste yenilendi."). `hat_bos` göndermeyen
    istemci (havuzcu, istasyon, çok havuzlu akış) ve çevrimdışı kuyruk bugünkü gibi çalışır.
  - `goc-durakla-2.sql` → `sira.durak_ms`: "Devam et" gerçek başlama saatini değiştirmez; işlenen satırların `durak_ms`'ine
    yalnız duraklamayla örtüşen süre eklenir (ara sırasında başlayan satır önceki kısmı taşımaz). Tahmin, kalan kilo, takılı
    uyarısı, ilerleme yüzdesi, ölçülen hız, makine saati ve hat denetimi etkin başlamayı (`baslama + durak_ms`) kullanır.
    Yanlış başlatma geri alınınca `durak_ms` sıfırlanır. Göç yoksa eski davranış (başlama ara süresi kadar ileri alınır).
  - Duraklat onayında "Vazgeç" vardır; başarıda onay düğmesi kalkar ve durum hemen yeniden okunur (önceden "Evet,
    duraklat" ekranda kalıp bant çizilmiyordu); hatada onay kapanır.
- **M3 — Fişsiz teslim ve ödeme rozetleri:**
  - Teslimi bitiren tek düğme fişi de basıyordu (`kasa.js` `fisBas` → `window.print`); yazıcı bozuksa teslim bitmiyordu. İki
    teslim ekranında da (yeni teslim ve ödemesi önceden alınmış kayıtlı teslim) **"Fişsiz teslim et"** (`#teslim-fissiz`)
    vardır: aynı `/teslim` isteği, gövdeye alan eklenmez, yalnız `fisBas` çağrılmaz. Fiş sonradan Bitenler'deki mevcut
    "Sıkım fişi" düğmesiyle basılır.
  - Biten sıranın durum rozeti tarayıcıda, o sıranın çözülmüş cari satırlarından hesaplanır (`cari.js` `odemeRozetleri`,
    `kasa.js` `siraOdemeRozetleri`); sunucuya alan gitmez. Teslim yok + satır yok → "Ödenmedi"; teslim yok + borç yok →
    "Ödendi · yağ bekliyor"; borç kalmış → "Veresiye"; teslim var → "Teslim edildi", borç kalmışsa yanında "Veresiye".
    Kasa kapalı, anahtar yok, cari yüklenmemiş ya da çözülemeyen satır varsa yalnız "Teslim edildi" (teslimsizde "Bitti").
    İlk rozet `durum bitti` / `durum teslim` sınıfını korur (teslim sayfası ve v6 süzgeçleri). Cari yüklenince liste yeniden
    çizilir; başka cihazın yaptığı tahsilat bu cihazda cari yeniden yüklenince (teslim, sayfa açılışı) görünür.
- **M4 — Borçlu bakiye kutusu:** v6'daki `html.yeni-panel.v6 .panel-ozet-kart` (beyaz zemin) `panel.css`'teki
  `html.yeni-panel .panel-kart-borclu` zeminini eziyordu (özgüllük 0,3,1 > 0,2,1); yazı beyaz kalıp okunmuyordu (1:1).
  `v6.css`'te aynı özgüllükte ve ondan sonra gelen `html.yeni-panel.v6 .panel-kart-borclu` zemini geri getirir: beyaz /
  `#9A3412` = 7,31:1 (test hesaplar ve yazdırır).
- **M5 — Fabrika anahtarı güvenliği** (`js/anahtarGuvenlik.js` saf metinler/karşılaştırmalar):
  - Anahtar sayfasında onaylı **"Anahtarı bu cihazdan kaldır"** (`#anahtar-kaldir`, ikinci dokunuş 8 sn içinde): yalnız
    bu cihazın yerel anahtarını siler (`anahtariSil`, izi de başlıktan düşer); sunucuya istek gitmez. Sonra bu cihazda
    isimlerin okunamayacağı ve parola/kurtarma kartıyla geri getirileceği yazılır.
  - Çıkış onayı (6 sn) dolunca "Çıkış iptal oldu, yeniden bas." yazar (ofis ve havuzcu). `/cikis` isteği 5 sn'de kesilir;
    yerel silme beklemez. Giriş ekranı bir kez "Çıkış yapıldı. Fabrika anahtarı bu cihazdan silindi." gösterir
    (`sessionStorage` `zd_cikis_bilgi`; sunucuya gitmez).
  - "Anahtarı yenile" önce `GET /api/yaghane/anahtar/etki` ile okunamaz olacak kayıtların YALNIZ SAYILARINI (üretici, cari,
    kasa, araç, personel; göçü olmayan `null`) ve anahtarlı eşlenmiş cihazları (ad, rol; sunucuda zaten düz) gösterir;
    fabrika adı aynen yazılmadan "Yeni anahtar oluştur" açılmaz. Uç yönetim kapısının arkasındadır, şifreli içerik dönmez.
  - Sunucu kuralı (i): `PUT /anahtar` anahtar izi varken yenilemede `fabrika_adi` ister (boşluk ve Türkçe büyük/küçük harf
    serbest); yoksa 400 `FABRIKA_ADI_GEREKLI`, iz değişmez. Yeni düz veri saklanmaz (ad sunucuda zaten vardır).
  - Sunucu kuralı (ii): anahtar izi varken CİHAZ oturumunda (`oturum.cihaz_id`) `X-Anahtar-Izi` başlığı olmayan şifreli
    yazım 409 `ANAHTAR_IZI_YOK` alır, mesajı "Bu sayfa eski sürüm, sayfayı yenileyin." (eski sayfa sunucu mesajını gösterir).
    Parola oturumları (tarayıcıda kullanıcı adıyla giriş, Android Patron) değişmez: Android Patron `/giris` ile oturum açar
    (`cihaz_id` yok) ve yazdığı uçlar (`olaylar/okundu`, `patron/cihaz`, `patron/ayar`) şifreli alan taşımaz (test kaynaktan
    doğrular). Yeni kaydedilen anahtarın izi bir sonraki `/gun`'u beklemeden ilk şifreli yazımda hesaplanır.

## YD19 — Çevrimdışı açılış (zs-60)

Amaç: Tablet ya da telefon interneti yokken açıldığında da kâtip çalışabilsin. İnternet varken hiçbir akış değişmez.

- **Ç1 — Anahtar ve son görülen veri (T1, T2):**
  - Son başarılı `/gun` cevabı `zs_cevrimdisi_gun` adıyla cihazda saklanır (`js/cevrimdisi.js`). Destek oturumunun verisi
    (`destek: true`) ve destek alanları saklanmaz. Gövde sunucunun gönderdiğinin aynısıdır: isim ve plaka şifreli, telefon yok.
    Sunucuya bir şey gitmez. Aynı veri 60 sn içinde yeniden yazılmaz. `zs_` önekli olduğu için çıkışta silinir.
  - Süreler: liste (sıra, özet, kabul) 24 saat (YD19.4'te sunucudaki şifreli ad ömrü 7 güne kadar uzadı; cihazdaki liste
    yine 24 saattir). 24 saat ile 7 gün arası yalnız kişisel verisiz
    ayar alanları (fabrika, rol, cihaz, ayar, yetki) kalır. 7 günden eskisi ya da cihaz saatinin 10 dk'dan fazla ilerisindeki
    kayıt silinir.
  - Soğuk çevrimdışı açılış: `ofis.js` ilk `/gun` başarısızsa saklı veriyi `veriUygula(govde, true)` ile aynı çizim yolundan
    gösterir. Son okuma saati saklı verinin saatidir: YD17 tazelik kuralı gereği Başlat/Bitti kapalı kalır. Ağa giden yan işler
    (defter temizliği, kantar istasyonu, nöbet, maske tamamlama) atlanır. Kayıtlı cihazda saklı verinin fabrika kısa adı
    `zs_cihaz_kisa_ad` ile eşleşmezse açılmaz.
  - Anahtar (T1): saklı veri sunucunun son verdiği `anahtar_izi`ni taşır. `cihazAnahtari` cihazdaki anahtarın izini onunla
    karşılaştırır. Tutmazsa (anahtar başka cihazda yenilenmiş) durum "eski" olur: isim çözülmez, şifreli yazım yapılmaz, cihazdaki
    anahtar silinmez. Havuzcu ekranı da saklı listeyle açılınca anahtarı bu yolla yükler.
  - Sayfa dosyaları: YD9'daki "ofise service worker eklenmez" kuralı değişti. `ofis.js` (kâtip ve kantar tableti) sw kaydeder;
    TV kaydetmez. sw önce ağa gider; güncelleme `guncelle.js`'in boşta kuralıyla olur. Ağ yokken sorgulu adres
    (`?gorunum=yeni`) önbellekte tam eşleşmezse sorgusuz kopya verilir.
  - Giriş sayfası internetsiz açılırsa kurulu cihaz kendi ekranına, saklı oturumu olan cihaz son rolünün ekranına gider
    (`giris.js` `cevrimdisiHedef`).
  - Kantar: saklı veriyle açılan kantarda tartım çevrimdışı kuyruğa alınana kadar (Ç2) B-101 uyarı kartı görünür; istasyon modu
    açılmaz.
- **Ç2 — Kantar brütü ve yeni müşteri çevrimdışı (T3, E1, E2):**
  - Ortak kuyruk (`js/cevrimdisiKuyruk.js`): ofis sayfasının üç kullanımı (kâtibin büyük düğmeli ekranı, normal ofis,
    kantar tableti) aynı `zs_ofis_kuyruk` ve `zs_ofis_yedek` anahtarlarını ve tek gönderim kilidini kullanır. Saha modu
    listeyi kendisi örter; normal ofis ve kantar `kuyrukOrtusu` ile örter (kuyruk boşken aynı nesne).
  - Kuyruk kaydı: sunucuya gidecek gövde (isim/plaka şifreli, telefon yok) + kayıt anı (`zaman`), geçici numara
    ("G-K7-3": rol harfi, cihaz no, günlük sayaç), şifrelendiği anahtarın izi (`iz`), bağlılık (`bagli`). Kantar darası
    kuyruktaki brüte `/sira/{op:<op_id>}/tartim` yer tutucusuyla bağlanır; brüt gidince sunucu kimliği yerine konur.
  - Üç sonuç (T5): gönderildi; durdu (ağ, oturum, 5xx/429, kesinti, `NOBET_GEREKLI`, `ANAHTAR_UYUSMAZ`, `ANAHTAR_IZI_YOK`,
    `ISTEMCI_ESKI`, `DESTEK_YASAK`, `OTURUM_YOK`, ya da kaydın izi son /gun izinden farklı: kayıt yerinde kalır);
    çakıştı (diğer 4xx: kalıcı `zs_ofis_kuyruk_cakisan` listesine geçer, bağlı kayıtlarıyla birlikte). Yeniden gönderme
    yeni dış `op_id` ile olur (sunucu ilk sonucu 3 gün saklar); kayıt anı korunur.
  - Sunucu (`src/cevrimdisi.mjs`): `POST /sira` isteğe bağlı `cevrimdisi: { gecen_ms, onay? }` alır. Kayıt anı = sunucu
    saati − `gecen_ms` (cihazın mutlak saati kullanılmaz). Numara geliş sırasına (MAX+1), yer kayıt anına göre
    `adilKonumHesapla` ile yalnız BEKLEYENLER (`sirada`) arasında: işlenen, biten, teslim edilen sıranın önüne geçilmez
    (E1). `gelis` = kayıt anı; `tahmin_baslama` yazılmaz. Cevapta `cevrimdisi: { gelis, onune_gecti }` döner; kâtibe tek
    satır: "G-K7-3 → 14. sıra, 2 kişinin önüne yerleşti". 48 saati geçen kayıt onaysız 409 `CEVRIMDISI_ESKI` (B-106).
  - Yedek kod havuzu (E2): cihaz başına en çok 20 kullanılabilir kod (`kod_yedegi.sahip` = "c:<cihaz_id>" ya da
    "k:<kullanici_id>"), 24 saat geçerli (geçerlilik kaydın yazıldığı ana göre ölçülür; 409 `YEDEK_SURESI_DOLDU`, V-110).
    İstemci süresine 2 saatten az kalan kodu kullanmaz; kullanılabilir kod 5 ya da azsa internet varken 20'ye tamamlar.
    Cihaz iptal edilince kullanılmayan kodları silinir. Aynı token ikinci kez: 409 `YEDEK_KULLANILDI` (V-109; hangi
    sırada olduğu `sira_no`/`sira_kod` ile söylenir, ikinci satır açılmaz). Tek istekte en çok 20 kod (önceden 10).
  - Göç: `goc-yedek-sahip.sql` (goc-sorgu-yuku.sql SONRASINDA; önce kod, sonra göç). Son satırdaki `goc_durum`
    ('yedek_sahip_hazir') yoksa fabrika başına en çok 60 kod sınırı uygulanır ve iptal silmesi yapılmaz.
  - Geçici fiş: yedek kod varsa gerçek kod ve QR basılır, "GEÇİCİ FİŞ · Geçici no G-K7-3 · Sıra no bağlantı gelince
    verilecek" yazar. Çiftçi sayfası ayrılmış ama henüz ulaşmamış token için "Kaydınız alındı, sıra numarası internet
    gelince verilecek." gösterir (sahte numara/saat yok); kayıt ulaşınca aynı QR gerçek numarayı gösterir. TV kayıt
    ulaşana kadar göstermez.
  - Kantar: saklı veriyle açılan kantarda 1. Tartım formu çalışır; anahtar doğrulanamadıysa (iz tutmuyor) B-101 uyarı
    kartı kalır. Kabul akışı açık fabrikada çevrimdışı yalnız tek sahipli (dökme) brüt formu açılır; istasyon (parçalı)
    akışı internet ister.
  - K10b: `/gun` sorgu sayısı değişmedi. Çevrimdışı gelen her yazmada +2..3 okuma (sıradaki bekleyenler, sayım; konum
    sıkışırsa toplu güncelleme). `/yedek` başına +1 sayım (+1 hazır işareti, ilk seferde).
- **Ç3 — Para ve teslim (T4, T5).**
  - Tahsilat (`/cari`), masraf (`/kasa`, yalnız `MASRAF`) ve tahsilatlı teslim internet yokken cihaz kuyruğuna
    (`zs_ofis_kuyruk`) girer (`js/cevrimdisiPara.js`). Kuyruk kaydı gidecek gövdenin aynısıdır: tutar/kategori/not
    şifreli; özet yalnız "Tahsilat · üretici no 12", "Teslim · sıra 9 · kod 4821". Saha modu bugünkü bekleyen-para
    yolunu kullanır (değişmedi).
  - Sunucu (`paraZamani`, `src/cevrimdisi.mjs`): `cevrimdisi.gecen_ms` gelirse cari, kasa ve teslim zamanı kayıt anı;
    kasa günü kayıt anının kasa günü. O gün kapatılmışsa 409 `GUN_KAPANDI` (V-204, `{gun}`); kâtip "Bugünün kasasına
    yaz" derse `cevrimdisi.bugune: true` ile bugüne yazılır. Bugün kapatılmışsa bugünkü kural (yazılır). Ters kayıt
    çevrimdışı alınmaz (400). Alan yoksa hiçbir şey değişmez.
  - `/cari` ve `/kasa` op_id'si şifreli verinin parçasıdır: çakışan kayıt yeniden gönderilirken op_id değişmez
    (`op_sabit`; bu uçlar reddi saklamaz, aynı op ikinci kez yazılmaz). Teslimde dış op yenilenir, cari op'ları aynı.
  - Saklı cari: üretici ve cari satırları sunucudan geldiği gibi şifreli, 7 gün (`zs_cevrimdisi_cari`, fabrika kısa adı
    ve anahtar iziyle; personel adı saklanmaz). Çevrimdışı açılışta bakiye ve tahsilat bu veriyle; kuyruktaki satırlar
    "gönderilmedi" işaretiyle bakiyeye eklenir.
  - Teslim çevrimdışı yalnız son veride "bitti" ve yağı yazılmış sıraya; aynı sıra kuyruğa iki kez girmez. Başka cihaz
    teslim ettiyse kayıt "Çakışan kayıtlar"a düşer.
  - Kasa defteri çevrimdışı: yalnız hızlı masraf ve bu cihazda bekleyen kasa satırları; kapanış, sayım, dünden kalan
    para, düzeltme ve iptal B-104. Bu cihazda bekleyen para kaydı varken gün kapanmaz (düğmeler kapalı, nedeni yazılı).
  - Göç yok. K10b: `/gun` etkisi 0; çevrimdışı para yazması başına geçmiş güne düşerse +1 okuma (`gun_kapanis`).
- **Ç4 — Kâtip ekranı (T1 kalanı, T5, T6).**
  - `#cevrimdisi-bant` (`js/cevrimdisiEkran.js`, bağlantı bandının arkasında): tek satır "Çevrimdışı · son veri 08:12 ·
    3 kayıt bekliyor" (çakışan varsa "· 1 çakışan kayıt"). İnternet varken kuyruk ve çakışan boşsa görünmez (ekran
    değişmez); saha modunda saha rozeti kullanılır. Dokununca: bekleyen kayıtlar (saat · özet · geçici no · eski anahtar
    A-102), son 5 "gerçek numara" satırı ("G-K7-3 → 14. sıra, 2 kişinin önüne yerleşti"), "Çakışan kayıtlar".
  - Çakışan kaydın düğmeleri: Yeniden gönder · 48 saati geçen için "Onayla ve gönder" (B-106) · kapanmış güne düşen para
    için "Bugünün kasasına yaz" (V-204) · Düzelt (ilgili ekran: #teslim/<id>, #uretici/<id>, #kasa, #sira) · Sil (iki
    dokunuş). Silinen kayıt kâtibe yazılır.
  - T6: internet isteyen sayfalarda (gün sonu, raporlar, kayıtlar, kim ne yaptı, ayarlar, anahtar, kullanıcılar,
    kullanım, stok, bakım) çevrimdışı açılışta sayfa kabının üstünde tek satır B-104 notu.
  - T1: çıkış bütün `zs_` kayıtlarını sildiği için bekleyen ya da çakışan kayıt varken çıkış, "Anahtarı bu cihazdan
    kaldır" ve "Anahtarı yenile" yapılmaz (B-104, nedeni yazılı). Kuyruğun yeni anahtarla yeniden şifrelenmesi YOK:
    başka cihazda anahtar değişirse kayıtlar A-102 ile durur ve listede kalır (sessizce düşmez).
  - "Yardım ve destek" → "İnternet yok" kartı gerçeğe göre yeniden yazıldı (ön koşul: cihaz en az bir kez internetle
    açılmış olmalı; yapılabilenler, B-104/B-105, çakışanlar).
  - e2e: `tests/sira_e2e/e2e_yd19.mjs` (yazıldı, bu oturumda çalıştırılmadı).

## YD19.3 — İşlenen, yağ ve randıman bitiş gününe (zs-63)

- **Tanım (tek yer):** bitiş günü = `yaghaneGunu(bitis, gun_baslangic)`; `bitis` boşsa `sira.gun`. Sunucuda
  `src/zaman.mjs` (`bitisGunu`, `gununBiteni`, `gunKaydirmaMs`), web'de `js/gunHesap.js` (aynı fonksiyonlar; `yaghaneGunu`
  da artık burada, `raporHesap.js` buradan alır). Gece 02:00'de biten iş önceki fabrika gününe yazılır (gün başı 05:00).
- **Bitiş gününe göre:** işlenen, işlenen kg, yağ kg, yağlı kg, yağsız, günlük randıman, "bugün işlenen" sıkım ücreti,
  TV yağı hazır, etiket kuyruğundaki yağ etiketi, ödeme bekleyen, yağcı gün özeti, teslim listelerinde "bugün / önceki".
- **Geliş gününde kalır:** gelen, gelen kg, iptal, bekleme, sıra no, kod; kod eşleştirme (`okutmaHesap.satirBul`), aynı
  kişinin diğer kaydı uyarısındaki "Kod 9259, 19.12" tarihi, `sira_gun_ozet`, sezon randımanı, makine saati, `gun_ozet`.
- `/gun`: hazır şemada UNION'a dördüncü kol `INDEXED BY sira_durum_bitis ... bitis >= gün başı AND bitis < ertesi gün
  başı` (dün gelip bugün biten ve teslim edilen satır listede kalır); göçsüz şemada aynı koşul OR ile.
- `/rapor`: tek sorgu `(sira_gun aralığı) OR (bitti AND sira_durum_bitis aralığı)` → `GROUP BY gun, bitiş günü`; geliş
  alanları geliş gününe, işlenen alanları bitiş gününe JS'de dağıtılır. Aralıktan önce gelip aralıkta biten iş sayılır.
  JSON alan adları ve sırası değişmedi. 90 günden eski gün (`gun_ozet`) geliş gününe yazılı kalır (aşağıda).
- `/kokpit`: `islenen_kg`, `cikan_yag`, `randiman`, `bitti_sayi`, ücret ve hak yağı bitiş gününe; geçmiş gün
  (`?gun=`) listesi o gün gelenler + o gün bitenler.
- **Sezon randımanı** geliş gününe göre kalır: geçmiş günler `sira_gun_ozet`'ten (geliş günü), bugün yalnız
  `s.gun === bugun` satırlarından; böylece hiçbir iş iki kez sayılmaz ya da atlanmaz (`tests/sira_worker/yd19_3.mjs` (f)).
- **`gun_ozet` (90 gün temizliği) değişmedi:** satırlar `gelis`'e göre silinir ve gün toplamı `ON CONFLICT DO NOTHING`
  ile bir kez yazılır; bitiş gününe yazmak için bir günün toplamı, o güne biten ama daha önce gelmiş (ve daha önce
  silinmiş) işleri de kapsamalıydı. Bu, artımlı toplama (silinirken bitiş gününe ekle) ve göç ister; sezon randımanının
  arşiv kısmını da kaydırırdı. 90 günden eski raporda işlenen geliş gününde görünür; toplamlar doğru kalır.
- Ekran: Bitenler'de saatin yanındaki tarih kendi gününden (`ozet.bitenTarihYazilari`): bitiş saatinin yanında bitiş günü
  ("22.12 · 09:09"), geliş günü farklıysa "geliş 20.12" notu. Göç yok.

## YD19.4 — Şifreli isim süresi (22.12.2026 proje sahibi onayı)

- `temizlik.mjs` (`adVeBulTemizlikSorgusu`): `sira.ad_sifreli` teslimden 24 saat sonra; iptalde gelişten 24 saat sonra;
  sırada / işleniyor / bitti ama teslim edilmemiş satırda gelişten 7 gün sonra silinir. Üst sınır her durumda gelişten 7 gün.
- `ad_maske`, `bul_tuz`, `bul_ozet`, `plaka_sifreli`, SMS numarası ve kabul plakası 24 saatte kalır.
- Ad ile `bul_*` aynı UPDATE'te ama ayrı kuralla (`CASE`): okunan satır yine `sira_gelis` üzerinde `gelis <= 24 saat önce`
  aralığıdır, ikinci tarama yok. Teslim gelişten önce olamayacağı için bütün koşullar bu aralığın içindedir.
- `sira.teslim` yoksa (goc-sonuc.sql uygulanmamış) eski kural: ad da 24 saatte silinir. Göç yok.
- Cihazdaki çevrimdışı liste (`zs_cevrimdisi_gun`) 24 saatte kalır. Daha önce silinmiş adlar geri gelmez.
- Test: `tests/sira_worker/temizlik_ad.mjs` (teslim sütunlu ve sütunsuz düzen, EXPLAIN ve okunan satır ölçümü).

### YD19.4 — Para güveni ve yazılar (zs-64)

- **B1:** "Henüz ödenmeyen" ve Teslim "Beklenen sıkım ücreti" tek hesap (`ozet.odenmeyenHesabi`): teslim edilen ve cari
  hareketi olan (hepsi okunabilen) iş sayılmaz (kalanı "Toplam veresiye"de, tam ödendiyse borç yok); iş sayısı yalnız
  tutara girenler. Cari kaydı okunamayan iş atılmaz: kg × fiyat ile tahmini sayılır, "N işin cari kaydı okunamadı" notu.
  Eski görünümün `ozet.beklenenUcret` kartı değişmedi.
- **B2:** "N aracın darası bekliyor, kesin değil" notu: sıkım ücreti kutusu, henüz ödenmeyen, Teslim kartı ve listedeki
  ücret, 7 günlük grafik, Raporlar, Gün sonu. `/api/yaghane/rapor` isteğe bağlı `darasiz_sayi` ve `darasiz_gunler`
  ({gün: sayı}) döndürür; yalnız sayı, aynı sorgunun ek SUM sütunu, kantar sütunları yoksa alan yok. Mevcut alanlar aynı.
- **B3:** Teslim ekranında dara eksikse "Teslim et" (ve "Fişsiz teslim et") kapalıdır; "Dara alınamadı, brüt kiloyla devam
  et" kutusu işaretlenince açılır (`k.t.daraOnay`, her müşteride işaretsiz). Gönderimde de `teslimEngel` denetlenir.
- **B4:** Kasa, cari ve rapor okunurken "Yükleniyor…" (`kasaBugunDurumu`, `kasaKiyasDurumu`, `cariV6Durumu`,
  `gostergeRaporDurumu`); "okunamadı" ya da "—" yalnız gerçek hatada. Yeni sunucu isteği yok.
- **C:** Teslim'de "bugün 09:09 · geliş 20.12"; gece yarısından sonraki saatte takvim tarihi ("22.12 00:17", gruplama aynı);
  "Tüm işlemleri gör →" yetkiliyse Kim ne yaptı (#iz), değilse "Gün toplamları →"; ofis istasyonunda "Bugün yok · önceki
  günlerden N kişi →" (#teslim); Raporlar tutarı kutu genişliğine göre küçülür; patron telefonunda hat durumu özetten
  hemen sonra (yalnız CSS sırası); Sistem & Kullanım sürümü `surum.js`'ten.
- Testler: `tests/sira_web/yd19_4_para.mjs`, `tests/sira_web/yd19_4_yazi.mjs`, `tests/sira_worker/yd19_4.mjs`.

### YD19.5 — Arama ve son rötuşlar (zs-65, yalnız web)

- **1 Arama:** Yeni görünümde üst aramaya yazınca sayfa değişmez; kutunun altında en çok 8 satırlık liste açılır
  (`aramaHesap.js` saf, `panel.js aramaListesiCiz`). Kaynak eldeki `/gun` listesi ve `ortak.aramaEslesir`; yeni istek yok,
  arama metni adrese/günlüğe/sunucuya gitmez. Satır: sıra no, kod, ad (destek oturumunda yok), durum, tek düğme
  (Sırada/İşleniyor → "Canlı sırada göster", Yağ yazılmadı → "Teslim sayfasında göster", Teslim bekliyor → "Teslim et →"
  yalnız `#teslim/ID`, Teslim edildi/İptal → "Bitenler'de göster"). Gidilemeyen sayfaya düğme yok (menü izinleri; destekte
  teslim sayfası yerine Bitenler). "…göster" aramayı korur ve satırı (`tr[data-sira-id]`) ekrana getirir. Canlı sıra,
  Teslim ve Bitenler'de tablo süzmesi sürer; liste orada yalnız sonuç başka sayfadaysa açılır. Klavye: ok, Enter, Esc.
  Eski görünüm ve kilitli kantar cihazı değişmedi. `panel-menu.aramaHedefSayfa` kaldırıldı.
- **2 Dara notu:** Gün sonu üretim kartı (işlenen kilonun yanında), Bitenler özeti (kart ve tablo özeti) ve Kayıtlar (o
  günün satırı `darasiz_gunler`, özet kutusu `darasiz_sayi`). `darasizNotuSayi` tek tanım `ortak.js`'te (ozet.js yeniden
  dışa aktarır). Kök neden: v6'da gün sonu şeridi kantar öğesini çizince notun tek yeri olan `#gunsonu-kantar-uyari`
  kartı `v6.css` ile gizleniyordu.
- **3** Teslim satırındaki "geliş" notu gelişin takvim tarihi (`ozet.gelisTakvimTarihi`); gruplama aynı.
- **4** "Önceki günlerden N kişi" `odenmeyenHesabi` ile aynı işleri sayar (sayım işlevi `ofisIstasyon.js`'ten verilir;
  `okutmaHesap.js` TV/havuzcu sayfasında da yüklendiği için ozet.js'e bağlanmaz). Bugün biten yağı yazılmamış ödenmemiş iş
  "Bugün 1 (yağ yazılmadı)"; cari okunurken "Yükleniyor…".
- **5–7** Grafik çubuğunda yalnız kilo, tek taban çizgisi; Teslim/Bitenler açılışında "Yükleniyor…"; telefon özetinde
  işlenen var yağ yoksa "Yağ yazılmadı".
- Testler: `tests/sira_web/yd19_5_arama.mjs`, `tests/sira_web/yd19_5_gun.mjs`.

### YD21 — Ofisteki Kantar sayfası sade (zs-67, yalnız web)

- **A Aynı araç iki kez açılmaz:** `kantarBekleyen.icerdekiAracBul` (saf) plakayı (`kantar.plakaAnahtar`; boşluk, tire,
  harf farkı önemsiz) sıradaki açık tartımlarda ve isim bekleyen kabullerde (dökme, parçalı) arar. 1. Tartım ve kabul formu
  yazarken "Bu araç zaten içeride (…)" + "Kaydına git →" gösterir, kaydet düğmesini kapatır, gönderirken yeniden denetler.
  Üst arama ve bekleyen listesi isim bekleyen kabulü de bulur ("Kantarda · isim bekliyor" / "Kantarda göster"); destek
  oturumunda kabul ve plaka aranmaz. Şifreli plakanın 24 saatte silinmesi aynı; eski araçta "plaka silindi".
- **B Sade sayfa (yukarıdan aşağı):** gösterge (bağlı değilken tek satır "Kantar bağlı değil, elle yaz · Bağlan") →
  BUGÜN şeridi (`bugunOzeti`: kabulden sıraya geçen araç bir kez; brütsüz elle kilo satırları araç sayılmaz; darası eksik
  araç brütle, "kesin değil") → tek giriş kartı "Dolu araç geldi" (Sıraya al = 1. Tartım `/sira`; İsmi sonra yazılacak =
  dökme `/kabul`; Box / çuval, parçalı = parçalı `/kabul`; plaka ve brüt `kp.giris`'te durur, seçim değişince korunur;
  kabul kapalıyken seçim yok) → tek liste "Boş dönüşü beklenen araçlar" (`bekleyenAraclar`, iki kaynak, en eski üstte) ve
  altında "İsim bekleyenler" → en altta kapalı seri ayarları. Kabul satırlarını ve formlarını `kabulPanel` yardımcı
  nesnesi (`kantarKabulSlotBagla`'nın ikinci bağımsız değişkeni) çizer; kabul işinden sonra `kantarSayfaYenile`.
  "Dara gir" iki kaynakta aynı form (`daraDenetle`: dara ≥ brüt engellenir, net büyük). Brüt 20.000 kg üstü bir kez daha
  sorulur; 0 ve boş brüt iki formda aynı uyarı (`brutDenetle`). Canlı sıradaki kabul bölümü, kantar tableti ve eski
  görünüm değişmedi.
- Testler: `tests/sira_web/yd21_kantar.mjs`.

## YD22 — Kantar tableti düzeltmeleri (zs-68)

- Brüt 20.000 kg üstü tablette de ofisteki `brutDenetle` ile bir kez sorulur ("34.200 kg yazdın, doğru mu?"; Evet / Hayır,
  düzelt). Yerler: dökme brüt, parçalı ilk tartım, kayıt düzeltmede brüt (değişmeyen eski değer sorulmaz), K1 kilo düzeltme.
- `POST /api/yaghane/kabul/:id/brut` (gövde yalnız `op_id`, `brut_kg`): kendi fabrikası + dökme + isim_bekliyor + dara boş +
  bağlı sıra satırı yokken; koşullar UPDATE WHERE'de de; 0 satır → 409; `tartim_kaynak = ELLE`, veri_surum artar, iz olayı
  `TARTIM_DEGISTI`. Cihaz izni yalnız ofis ve kantar rolünde. Göç yok.
- K2 kilosu "Değiştir" ile plakaya dönüp devam edince korunur; ana ekrana dönünce silinir, sonraki araca geçmez.
- K1 özeti `bugunOzeti` (ofisle aynı); darası eksik varken "Bugün kilo" + "darası eksik N". Fabrika günü /gun `gun`
  alanından, yoksa `simdi` + `ayar.gun_baslangic`.
- K4 alt bölümü (Brüt/Dara/Net, uyarı, SMS bilgisi, Darayı onayla) sticky. Ekran değişince sayfa başa döner; aynı ekranın
  yeniden çiziminde kaydırma ve odaktaki kutunun imleci korunur.
- SMS kapalıyken isim bekleyen araçta SMS satırı çıkmaz; K4 bilgi yazısı SMS demez.
- Ofis seçimleri: "Hemen sıraya al", "İsmi gelince sıraya al".
- /kur/: kullanıcı oturumu açıksa `/api/kur/esles`'ten önce sorulur (Vazgeç daveti harcamaz; denetim ağ hatasında kurulumu
  engellemez; üç yol aynı kapı, `kurKapisi.js`). İptal sayfasında "Kullanıcı girişi yap" → `/yaghane/?kullanici=1`; giriş
  sayfası bu parametreyle /gun'u yönlendirmesiz sorar (200 → hedef, 401 → form).
- Denetim: K1'de "Aracı iptal et" ayrı satırda küçük yazı düğmesi (12); K4'te araç seçilince kilo kutusu görünür yere
  gelir ve seçili plaka kutuda yazar; /kur sorusunda odak "Vazgeç"te, eşleşme başarısızsa yapıştırma kutusu yine açık.

## YD23 — Teslim, Kasa ve Gün sonu düzeltmeleri (zs-69)

- Devir önceki kapanıştan geliyorsa ve arada kapatılmamış gün varsa Kasa ve Gün sonu'nda uyarı + "… gün sonunu aç"
  (`kasaHesap.atlananGunler`). Kâtip dünden kalan parayı kendisi kaydettiyse uyarı çıkmaz. Hesap değişmedi.
- 50.000 TL üstü elle masraf / giriş ve borçtan fazla tahsilat ikinci basışta kaydedilir (`kasa.tutarOnayla`); çift
  tıklama onay sayılmaz, form değişince soru kalkar. Boş, 0 ve eksi tutar eskisi gibi reddedilir.
- Teslim listesi süzgeci: Hepsi / Yağı hazır / Yağı yazılmamış (yalnız görünüm, `html[data-v6-teslim]`).
- Teslim formunda kartı olmayan müşteri için "“Ad” adıyla kart aç ve seç" (aynı ad varsa çıkmaz).
- Gün kapalıysa önce yazdırma düğmeleri; "Yeniden kapat" yeşil büyük düğme değil. Kasa'daki ikinci "Masraf gir" kalktı.
- K4: dara uyarısı çıkınca son tuş sırası sabit alt bölümün arkasında kalmaz.
- Testler: `tests/sira_web/yd23_para.mjs`, `tests/sira_e2e/e2e_yd23.mjs`. Göç yok, sunucu değişmedi.

## YD24 — Yeni müşteri ve Canlı sıra düzeltmeleri (zs-70)

- Fazla sıfır: `ortak.kasaUyarisi` dökmede 10.000 kg, kasa/çuval/box'ta 20.000 kg üstünü de bir kez sorar (ofis, düzeltme ve
  havuzcu aynı işlev); Yeni müşteri önizlemesinde yazarken görünür.
- Aynı isim sıradaysa ya da işleniyorsa bilgi notu (`#y-ad-sirada`; engellemez, isimler yalnız bu bilgisayarda çözülür).
- QR kartında "+ Sonraki müşteri" (F2 ile aynı form). "Bugünkü sıra" başlığında kısa özet; kutular altta kalır (YD17.1 K3).
- Önünde bekleyen varken satırdaki "Başlat" bir kez sorar (6 sn'de vazgeçer); ilk sıradaki sormaz. Sunucu değişmedi.
- Satırdaki "Bitti" bildirimi: "… bitti. Yanlışsa Bitenler'den geri al." + "Yağı yaz". 1,5 sn'lik hat kilidi aynı (YD17 M2).
- `#mesajlar` doluyken sayfa kaydırılmışsa üstte yapışık; kırmızı hata sayfa değişince kalkar.
- Test: `tests/sira_e2e/e2e_yd24.mjs`, `tests/sira_web/test.mjs`. Göç yok, sunucu değişmedi.

## YD25 — TV ekranı düzeltmeleri (zs-71)

- Saat her zaman Türkiye saati (UTC+3) ve sunucu saatiyle düzeltilir; televizyonun saat dilimi ya da saati yanlış olabilir.
- Bekleyen satırında "Sıradaki" / "Önünde N kişi · ~saat" (daha büyük yazı). Başlıklar: "ŞU AN SIKILAN", "SIRA BEKLEYENLER".
- Çağrı kutusunda sıra no + kod (ad yine yok). Yağ yazılmadıysa "Sıkımınız bitti · … · Yağınız ölçülüyor"; kişi en çok 45 dk
  yağı hazır listesinde "yağı ölçülüyor" diye durur. Kutu açıkken alttaki anons şeridi gizli (ses sürer).
- Ses tercihi bu tarayıcıda hatırlanır (`zd_tv_ses`); yenilenince "Ses kapalı · açmak için ekrana bir kez dokun".
- "Tam ad göster" açılırken bir kez sorulur. `tv.html` gövdesi değişmedi.
- Canlı sıra: arama açıkken de önünde bekleyen varsa "Başlat" sorar (YD24'teki eksik).
- Test: `tests/sira_e2e/e2e_yd25.mjs`, `tests/sira_web/test.mjs`. Göç yok, sunucu değişmedi.

## YD26 — Çiftçi sayfası düzeltmeleri (zs-72)

- Sıkım bitti, yağ yazılmadı: "Sıkım bitti · yağınız ölçülüyor" (TV ile aynı); "yağınız hazır" yalnız yağ yazılınca.
- Ücret ile hak yağı "para ile … ya da yağ ile …" diye yazılır (ikisi birden kesilmez).
- Saat gününü de söyler ("bugün 03:40 civarı"); "Zeytininizin sıkılacağı saat" ve 20 dakika önce gelin notu (`#gelis-not`).
- `/bul`: sade etiketler; yağhane adı bu telefonda hatırlanır (`zs_bul_fabrika`; kişisel veri değil, kod saklanmaz).
- TV: yağı Bitti penceresinden sonra yazılanlar da 60 sn çağrılır (`gecCagriEkle`; pencere yalnız o ekranda).
- Not: "Sıram gelince haber ver" (Web Push) canlıda kapalı: VAPID anahtarı ve goc-bildirim.sql yok (KURULUM 4b).
- Test: `tests/sira_e2e/e2e_yd26.mjs`, `tests/sira_web/test.mjs`. Göç yok, sunucu değişmedi.

## YD27 — TV ekranı yeniden (zs-73)

- Tek TV görünümü vardır (`?gorunum=eski` kalktı). Üstte sıradaki müşteri sabit kartta, altında sıra listesi kendiliğinden akar.
  Şu an sıkılanlar, yağı hazır olanlar, bugün tamamlanan ve sıra bitiş saati TV'de gösterilmez (kullanıcı kararı).
- Kilo: tartıldıysa "Brüt … · Net …"; boş tartım yoksa "Net bekleniyor"; elle girilende yalnız kilo (`kiloParcalari`).
- Yağı yazılan müşteri tam ekran sarı çağrıyla çağrılır: 20 sn, 2 dakika sonra bir kez daha (`cagriEkle`, `aktifCagri`).
  Çağrılar üst üste binmez; teslim edilen çağrılmaz. "Yağı ölçülüyor" TV'ye yazılmaz. Pencere yalnız o ekranda tutulur.
- Ses: "dıt dıt" ve bir kez kısa adla okuma; tarayıcı ilk dokunuşu ister.
- Ölçüler `--u` birimiyle (16:9'da yüksekliğin yüzde biri): basık telefon ekranında da en az 3 satır görünür.
- Sıkım ücreti alt banttadır (`tarifeMetni`). Tam ad varsayılan kapalıdır; açılması KVKK metninin güncellenmesine bağlıdır.
- Test: `tests/sira_e2e/e2e_yd25.mjs`, `tests/sira_web/test.mjs`. Göç yok, sunucu değişmedi.
- Açık not (havuzcu ekranı): `e2e.mjs` "asit 0,3" adımı arada bir takılıyor (2 kez görüldü); Biten → Düzelt formunda kaydetme yarışı olabilir. Havuzcu turunda incelenecek.

### YD28 — TV düzeltmeleri (zs-74)

- Liste satır satır kayar ve her satır başında 2,2 sn durur (`siradakiDurak`). Önceki günden kalanın adının yanında "dünden" / "önceki günden" yazar (`gelisGunuNotu`).
- "Önünde … kişi", saat ve brüt daha okunur. Ses kapalıyken yalnız kısa "Ses kapalı" görünür.

## YD29 — TV'de tam ad ve "adı görünmesin" (zs-75)

- `goc-ad-gizli.sql`: `sira.ad_gizli` (1 = TV'de yalnız kod). `POST /api/yaghane/sira/:id/ekran-ad {gizli}`; yeni müşteride `ad_gizli: true`. `/gun` → `ayar.ad_gizli` ve satırda `ad_gizli`.
- Göç yokken işaret görünmez ve TV'de tam ad açılmaz (`tamAdAcikMi`): KVKK metni 1.3 çiftçiye bu hakkı söyler.
- KVKK metni Sürüm 1.3 · 23 Aralık 2026 (kullanıcı onayladı). Uygulamadaki metinler sonraki APK'da denetlenir.

### YD30 — TV listesi durmadan akar (zs-76)

- Kullanıcı kararı: YD28'deki satır satır durma kalktı. Akış tarayıcı animasyonudur (`kaymaYenile`, `akisSuresi`, `akisAni`); satırlar yenilenince ve müşteri eklenince aynı yerden sürer.

### YD31 — Sesli çağrı ekrandaki adı okur (zs-77)

- Tam ad açıksa ad soyad, kapalıysa kısa ad, "adı görünmesin" işaretliyse yalnız kod okunur (`gosterilenAd`, `okunusAdi`).

## YD32 — Veresiye ve Üreticiler (zs-78)

- Aynı adla ikinci kart sorulur (`ayniAdSorusu`): Üreticiler, teslim ekranı ve kantardaki üretici formu. Varsayılan yol var olan kart.
- Okunamayan satırı olan üreticinin borcu "0" değil "Bilinmiyor" (`okunamayanHaritasi`); toplam "en az" diye yazılır.
- Üst arama müşteri kartlarını da bulur. Veresiye satırında "Tahsilat al". Para sorularında "Vazgeç, düzelteyim".
- Teslimle yazılan sıkım satırı şifreli içerikte `teslim: true` taşır; kartta "yağı teslim edildi" görünür (yalnız YD32'den sonraki teslimler).
- TV: ilk çağrı, başkasının tekrar çağrısının önüne geçer (`cagriEkle`, `tekrar`).

### YD33 — TV sesi (zs-79)

- Hata: ses `pointerdown`da açılıyordu; telefonda tarayıcı izni parmak kalkınca verir, ses çıkışı askıda kalıyordu ve ekran "açık" sanıyordu.
- Ses durumu artık `AudioContext.state` ile ölçülür (`sesDurumuGuncelle`); kapalıysa "Ses kapalı · ekrana dokun" yazar. Çağrı ekrandayken dokunulursa o çağrı çalar.

## YD34 — TV son tasarım ve 60 harflik isim (zs-80)

- TV'de tahmini saat yoktur (kart, liste, bant); saat çiftçi sayfasında ve panelde kalır. "Sıkım hattı aktif" kalktı, duraklatmada "Kısa ara" yazar.
- Üst satır: marka solda, yılsız tarih ve iri saat sağda. Karşılama yazısı alt bandın sonunda; bekleyen yokken büyük kartta.
- Liste başlığı `listeBasligiKur` ile JS'ten eklenir (tv.html değişmez); başlık ve satırlar aynı sütun ızgarasını kullanır.
- Satır en az 10,4u. Ad 20 harfe kadar 5,4u, 40 harfe kadar 4,6u iki satır; daha uzunu küçülür, kesilmez (`adBoyu`). "dünden" notu sarı çağrıda da çıkar.
- Boş tartım yoksa "Boş tartım bekleniyor"; elle girilen tek kiloya "Net" yazılmaz.
- `zd_tv_ayar` içindeki duyuru eski varsayılanla birebir aynıysa yenisi gösterilir (`ESKI_VARSAYILAN_DUYURU`); fabrikanın yazısı değişmez.
- Müşteri adı kutuları `adKutusu.js` kullanır: 60 harf ve 80 bayt (sunucudaki `AD_DESENI` 84 bayta kadar alır; Türkçe harf 2 bayt).
  Sığmayan harf kutuya girmez ve altta not çıkar. Klavye harf birleştirirken metne dokunulmaz.
- Test: `yd34_tv.mjs`, `yd34_ad.mjs`, `test.mjs`; e2e: `e2e_yd25.mjs`. Göç yok, sunucu değişmedi.

## YD35 — TV son kontrol düzeltmeleri (zs-81)

- Üretici kartından ötekine geçerken önceki müşterinin borcu ve Tahsilat düğmesi, veri yenilenene kadar ekranda kalıyordu; artık "Müşteri kartı açılıyor…" yazar (`kasaSayfa`, `yeniKart`).
- `gosterilenGun`: gün, yuvarlanmış saate göre bulunur (23:52 → "yarın 00:00", "bugün 00:00" değil). Çiftçi sayfası ve panel aynı işlevi kullanır.
- TV: "Boş tartım bekleniyor" sıradaki kartta sarı ve iri, listede beyaz. `adBoyu` harf sayısına değil, adın iki satıra sığmasına bakar. 900 pikselden dar ekranda düğmeler kartın üstünde değil, bandın üstündedir.

## YD36 — Usta ekranları ve parasız teslim (zs-82)

- Kasa açıkken gövdesiz teslim yoktur (`parasizTeslimYasak`): havuzcu 403, ofis 409. Havuzcuda "Teslim ofiste" yazar; eski ofis görünümü ve etiket okutma tahsilat ekranını açar. Kasa kapalıyken teslim eskisi gibidir.
- Kasa açıkken teslimi yalnız ofis geri alır (geri alma cari ve kasa satırlarını da siler).
- Teslim edilmiş ama cari satırı olmayan sıra "Parası yazılmadı" rozeti ve "Parasını yaz" düğmesi alır; bu satırda 30 dakika sınırı aranmaz (`parasizTeslimMi`).
- Havuzcu listesinde Başlat, önünde bekleyen varsa sorar. `dugme` (ortak.js): "emin misin" sorusundan sonraki 700 ms içindeki dokunuş sayılmaz; bütün iki dokunuşlu düğmelerde geçerlidir.
- Yağ sınırı yazısı tek yerde (`yagSinirMetni`); havuz okutmasında "Geri al" 10 saniye.

## YD37 — Yağcı istasyonu düzeltmeleri (zs-83)

- `onaylandiMi` (ortak.js): uyarı çıktıktan sonraki 700 ms içindeki gerçek dokunuş onay sayılmaz; "yeniden bas" isteyen bütün formlarda geçerlidir. Y4 "Onayla" da ekran açıldıktan 700 ms sonra çalışır.
- Tank ya da bidon değişince eski fark uyarısı kalkar (`onaySifirla`). Y5 "Kaydedildi" yazısı beyaz.

## YD38 — Yağ deposu, teneke, pirina ve sayı okuma (zs-84)

- Elle yazılan miktar tek yerde okunur: `kantar.js` `sayiOku`. "1.000" bindir, "12,5" ve "12.5" ondalıktır, okunamayan yazı null'dır (kilo, litre, adet, ton, bakım saati). Tartı cihazından gelen metin `hamSayi` ile okunur; orada "12.345" on iki kilodur. Para `kurusOku` ile okunur (değişmedi).
- Depo, teneke ve pirina sayfasında yarım kalan form korunurken sayılar ve hareket listesi `bolumYenile` ile tazelenir (önceden eskide kalıyordu).
- Tanka sığmayan giriş, buçuklu adet, harfli pirina ve ileri tarihli pirina kaydedilmez (ileri tarihi sunucu da reddeder).
- Yazan kullanıcının adı stok ve ambalaj hareketinin şifreli açıklamasındadır (`kim`); sunucu okuyamaz. "Kim ne yaptı" sayfasında stok olayı yoktur (olay kod listesi göç ister).
- `/gun`: önceki 3 günde bitip bugün teslim edilen satır da gelir (Bitenler ve "Teslimi geri al").
- Hep "—" duran üç kart kaldırıldı. `yd21_kantar.mjs` testindeki "dün" sabit güne bağlandı.

## YD39 — Raporlar, ayarlar, "Kim ne yaptı" (zs-85)

- **Kaybolan depo litresi (kök neden):** `semaHazirla` tarama bitmeden "tarandı" diyordu. Uyanan sunucuya aynı anda gelen
  ikinci istek "özet tablosu yok" sanıp hareketi yazıyor, `tank_bakiye`'yi artırmıyordu. Artık aynı taramayı bekler; yazan
  yollar `stokOzetiHazir` kullanır (geçici okuma hatası işlemi durdurur). Saatlik onarım tek SQL içinde yeniden hesaplar.
- **Çevrimdışı teslim:** hak yağı, emanet ve kap çıkışı kayıt anıyla (`tz`) yazılır; eskiden stok satırı hiç yazılmıyordu.
- **goc-iz-2.sql:** `olay.kod` listesine AYAR_DEGISTI, KULLANICI_EKLENDI, KULLANICI_SILINDI, TESLIM_EDILDI, DEPO_HAREKETI,
  AMBALAJ_HAREKETI, PIRINA_YAZILDI; `silinen_kullanici` (yalnız giriş adı, 90 gün). Göç yokken yeni olaylar yazılmaz,
  gerisi çalışır. Silinen kullanıcının numarası yeniden verilmez. Android `/olaylar` uyarılarına bu kodlar girmez.
- Sırasız tahsilat satırında müşterinin şifreli kartı gelir; ad yalnız tarayıcıda açılır.
- **Raporlar:** Dün, Bu ay, Geçen ay, Tarih seç (en çok 400 gün). `gun/hafta/ay/sezon` aralıkları değişmedi (Android ile
  ortak). Açılamayan para kaydı varsa uyarı ve günleri toplamların üstündedir.
- **Ayarlar:** kaydedilmemiş yazı yenilemede ezilmez, sayfadan çıkınca söylenir; kapasite "1.500" bin beş yüzdür.
- **Yalnız patron:** İstasyon, Araç kabul, "Havuzcu telefonuna aktar" ve "Kurtarma kartı" da pasiftir.
- **Gösterge:** önceki gün bitip bugün teslim edilen iş "bugün işlenen"e katılmaz (notta ayrı); anahtarsız tarayıcıda
  "Henüz ödenmeyen" tahmini tutar göstermez.

## YD40 · Ofis ve sıra güvenliği (zs-86)

- Başlatma üç görünümde de ofis.js içindeki baslatYap üzerinden geçer. Onaydan önce ve sonra tam bekleme listesi okunur. Saha çevrimdışıysa görünür yerel kuyruk da hesaba katılır. Worker, gönderilen konum, kg ve öndeki kişi sayısını aynı UPDATE içinde sınar. Arama ve filtre yalnız gösterimi değiştirir.
- Taşıma mevcut tasi uç noktasını kullanır. Beklenen komşu ve konumları değişmişse işlem reddedilir. İki konum aynı SQL komutunda yer değiştirir. Ters taşıma, satırlar hâlâ beklenen konumlarda komşuysa sunulur.
- Bitiş yanıtında bitis değeri döner. Ofis hem bildirimdeki hem satır menüsündeki geri almada bu değeri gönderir. Geri alma aynı bitişi, süreyi, yağ ve dolum yokluğunu, teslimi, sonradan başlayan işi ve etkin cari, stok ve ambalaj kayıtlarını denetler. Yağ yazılmışsa ofis yag_sil ve gördüğü eski_yag ile onaylar. Yağ aynıysa ve teslim, para, depo kaydı yoksa yağ ve dolum silinir. Hızlı geri alma yağ silmez. Eski istemcilerin bitis göndermeyen açık dolum geri alma yolu korunur. Yeni ofisle birlikte önce Worker güncellenmelidir.
- Yağ yazma ve teslimde görülen tartım ve bitiş, yağ düzeltmede önceki yağ da doğrulanır. Yeni kasalı teslimde cari varsa yeniden hareket eklenmez. Kayıtlı teslimde aynı üreticinin cari kaydı aranır. Tutarlar mevcut kuruş hesaplarından gelir. Şifreli içerik, kimlik doğrulama ve istemci anahtarları değişmez.
- Canlı sıra filtrelerinde Tümü aktif işleri, Yağ bekleyen yağı yazılmamış teslim bekleyenleri gösterir. Ödeme bekleyen yalnız cari verisi doğrulanabilen teslim bekleyenleri kapsar. Veresiye defteri teslim sonrası borçlar için geçerlidir. Ek satır isteği yoktur.
- Kompakt tercih cihazda zd_kompakt anahtarında 0 veya 1 olarak tutulur. Uygulama dosyası eklenmedi. Önbellek ve istemci sürümü zs-86. Veritabanı göçü yok.
- Yerel tarayıcı denemesi için PLAYWRIGHT_YOLU, CHROME_YOLU ve SIRA_EKRAN ayarlarıyla node tests/sira_e2e/yd40.mjs çalıştırılır. Tek tarayıcıda bellekteki yerel fabrikayı kullanır.
- Kasalı teslimde atomik D1 batch, teslimi boş satırı geçici olarak teslim zamanının negatifiyle işaretler. Cari, stok, ambalaj ve tarife sorguları yalnız bu işareti kabul eder. Kasa kendi cari hareketine bağlıdır. Batch bitmeden gerçek pozitif zaman yazılır. Başka cihaz aynı milisaniyeyi gönderse de tamamlanmış kaydın pozitif zamanı üzerinden hareket ekleyemez. Hata durumunda batch bütünüyle geri döner.

## YD41 · İki ekran arasında tazelik (zs-87)

- `/gun` cevabı `veri_surum` taşır. Sayı değişince ofis ekranı kasa, gün sonu, masraf, cari ve depoyu arkada yeniden okur;
  eski sayılar o arada ekranda kalır. Cari yalnız son bilinen kimlikten sonrasını ister; teslim geri alındıysa baştan okunur.
- Üretici, cari, elle kasa satırı, açılış devri, gün kapanışı ve pirina yazımı da artık `veri_surum`u artırır.
- Yarım yazı varken kasa yeniden çizilmez; "toplamlar eski · Yenile" uyarısı çıkar.
- Gün kapatılmadan hemen önce kasa bir kez daha okunur; arada kayıt girildiyse kapanış durur, toplamlar yenilenir.
- Yağı yazılmış Bitti geri alınınca `YAG_DUZELTILDI` (eski litre, `islem = bitti_geri`) olayı yazılır.
- Canlı sırada işlem sütunu sağda sabittir. Ayarlar, ilk `/gun` cevabı gelene kadar kilitlidir.
- Büyük düğmeli ekrandaki Başlat sorusu 20 saniye bekler; süre dolunca başlatılmadığını söyler.

## YD43 · Canlı kontrol düzeltmeleri (zs-88)

- Kasa, ekranın kendi doldurduğu "Dünden kalan para" kutusunu ve içinde imleç duran boş kutuyu yarım yazı saymaz;
  başka ekranın kaydı kendiliğinden gelir. Elle değişen kutu varken uyarı ekranın üstünde sabit durur.
- SMS ayarı, gerçek durum okunmadan düğme göstermez. Personel ve destek listeleri okunurken "yok" yazmaz.
- Doğrudan açılan Gün sonu depoyu da okur. Menüdeki teneke/bidon rozeti yeşil bidonu da sayar.
- Canlı sırada Durum ve Tahmini sütunu sabit İşlem sütununun altında kalmaz. Rapor grafiği en yeni günle açılır.

## YD44 · Kantar güvenliği, telefon görünümü ve ofiste Box (zs-89)

- **Dara ve brüt araç kilidi:** K4'te farklı araç seçilince yazılan dara, tartım kaynağı (`ELLE`), hata ve onay durumu
  sıfırlanır; aynı araca yeniden basınca korunur. Gönderim sürerken araç değiştirilemez. Onay düğmesinde seçili araç
  yazar (`Darayı onayla · <plaka | Sıra N | Plakasız araç>`). K2 "Değiştir" yalnız aynı plaka ve akışta brüt/onayı taşır.
- **Belirsiz yanıtta çift kayıt koruması (`js/tekSeferGonder.js`):** Ağ hatası, zaman aşımı ya da 5xx yanıtında sonuç
  belirsiz sayılır; gönderilen gövde `op_id` dahil yalnız bellekte (RAM) saklanır, form kilitlenir ve "Yeniden dene" aynı
  gövdeyi aynı `op_id` ile yollar. 2xx/4xx kesin yanıtında bekleyen silinir; 4xx sonrası düzeltilen form yeni `op_id`
  kullanır. "Kaydet · araç bitti" işinde `/parca` 201 olup `/kapat` başarısız olursa form temizlenir, kayıt listede görünür
  ve yalnız `/kapat` yeniden denenir. K2/K3/K4/K_PLAKA/K_DUZELT/K1 brüt, `kabulPanel.js` ve `aracPanel.js` aynı yardımcıyı
  kullanır; `kantarPanel.js` ve Yeni müşteri çevrimdışı kuyrukları korunur.
- **Telefon görünümü (≤ 600 px):** K4'te araç seçilince liste katlanır ("Aracı değiştir" ile açılır), uzun SMS notu sabit
  alandan kayan bölüme iner ve 360×640 klavye açıkken dara kutusu, brüt, net ve onay düğmesi birlikte görünür. K2 20.000 kg
  üstü soru açıkken alttaki kayıt düğmelerinin yerini alır. K1 kart düğmeleri tam genişliktir, "Aracı iptal et" ≥ 16 px
  ayrı ve 48 px yüksektir; `gelisYazisi` kullanılır, başlık "Açık araçlar (N)", bağlantı satırı tek satırdır. Nöbet
  çubuğu ekranı taşırmaz, "Bitir" ≥ 48 px, `K_DUZELT` Kaydet düğmesi yeşildir ve kilo ile "kg" ayrı satıra düşmez. Tablet
  düzeni (≥ 601 px) görünüm olarak aynı kalır.
- **Ofis Yeni müşteri ekranına Box:** `ayar.kabul.goc` doğruysa dördüncü seçenek "Box" JS ile eklenir (`ofis.html` gövdesi
  değişmez), 1–500 tam sayı istenir, "Kutularla tartıldı" / "Kutusuz net kilo" zorunludur (`boxDaraHesapla` ile net hesap).
  Kantar kapalıyken 409, araç sayımına karışma ve sonradan dara ezilmesi riskleri nedeniyle yalnız NET `kg` gönderilir
  (`brut_kg`/`dara_kg` gönderilmez); araç brüt/dara alanları doluysa Box ile birlikte kaydedilmez. Çevrimdışı kuyruk ve
  aynı `#yeni-form`'u kullanan `saha.js` net kiloyu taşır; ayrı form olan havuzcu ekranına eklenmedi.
- **Denetimde eklenenler:** Kayıt yazıldıktan sonra SMS ve liste yenilemesi sürerken form kilitli kalır (`kilitliBekle`);
  açık kalırsa ikinci dokunuş yeni `op_id` ile ikinci kayıt açardı. İstek 25 saniyede cevap gelmezse kesilir ve belirsiz
  sayılır. Belirsiz kaydın satırı listeden düşerse genel kutu çıkar, ekran çıkışsız kilitlenmez. `/kapat` reddedildikten
  sonra yazılan mal sahibi kaybolmaz; parçalı tutarlılık denetimi bütün parçalar önceden kaydedilmişken de yapılır.
  Araç seçilmeden alınan dara ilk seçimde korunur. 360×640'ta bütün rakam tuşları sabit alanın üstündedir.

## YD46 · Teslim ekranı hızı, gerçek ödeme fişi ve küsurat yuvarlama (zs-90)

- **Bildirim ve uyarı temizliği:** Bir işin "teslim edildi · Geri al" bildirimi başka işin teslim ekranı açılınca kalkar
  (listede ve Bitenler'de kalır). "Üretici eklendi." şeridi hesap özetini örtmez. V-101 düzeltme sebebi uyarısı başarıda
  kalkar ve bilgi mesajı çıkar; Yeni müşteri Box tartım seçimi uyarısı seçim yapınca kalkar (başka işin uyarısı silinmez).
- **Tek ortak gerçek ödeme özeti (`cari.js` `siraOdemeBilgisi`):** Teslim edilmiş işin çözülmüş cari hareketlerinden
  (iptal ve ters kayıtlar hariç, sonradan tahsilat teslim anından ayrı) tek noktada ödeme dökümü kurulur. Hem Bitenler
  (`bitenTeslimOzeti`) hem sonradan basılan sıkım fişi (`ofis.js sonucFisBas`) aynı kaynağı kullanır; ambalaj sıkım
  ücretiyle karışmaz. Kasa kapalı, kayıt yok ya da okunamadıysa tahmin yazılmaz ("Ödeme bilgisi yok / okunamadı"), hak
  yağı düşülmez; destek oturumunda tutar gizlenir. Havuzcu fişi (`yalnizYag: true`) yalnız çıkan yağı basar.
- **Sıkım fişi ve açık randıman:** Teslim anında basılan fiş ile sonradan basılan fiş aynı yağ ve tutar satırlarını
  üretir; sonradan tahsilat ayrı "Sonradan ödenen" satırındadır, "Güncel bakiye" doğrulanamıyorsa yazılmaz, çevrimdışı
  önbellekten geliyorsa tarih taşır. Teslim edilmemiş işte seçenekler ("Parayla: … · size …" ve "Yağ ile: … hak · size …")
  ayrı gösterilir. Bütün sıkım fişlerinde "1 litre/kilo yağ X kilo zeytinden" yazar; asit ayrı satırdadır.
- **Teslim düzeni (1366×768 ve ≤ 900 px):** Tekrar eden başlık ve çift dolgu kalktı; `.panel-hesap-govde` kendi içinde
  kayar, ana düğme (`#teslim-et-yazdir`) ve engeller hep görünür kalır. "Fişsiz teslim et" ve "Yalnız kaydet" ikincil
  sıradadır. ≤ 900 px'te toplam ve ana düğme sabit alt çubuktadır. "Yağ ile" seçilince ambalaj ve eski borç yoksa para
  kutuları gizlenir ve eski değerleri hesaba girmez. Depoda emanet varsa "Müşteriye X · depoda emanet Y" ayrılır.
- **Küsurat yuvarlama (`kusuratYuvarlamaHesabi`, `indirimSebepCoz`):** Bu işin para ücreti + ambalajı alttaki 100 TL'ye
  iner (eski borç değişmez); mevcut indirim yolundan `"küsurat"` sebebiyle yazılır, tarife altı bildirimi korunur. Tek
  dolu ödeme kutusu otomatik güncellenir ve ikinci basışta geri alınır; ücret şekli/ambalaj/kilo/tarife değişirse
  yuvarlama kaldırılır ve kullanıcıya söylenir. Elle 100 TL altı indirimde boş sebep `"küsurat"` sayılır.
- **YD47 düz hesap (`duzHesapHesabi`, zs-91):** Yüzlük yuvarlamanın yanında alttaki 500 TL de önerilir (3.600 → 3.500,
  4.200 → 4.000). İndirim en çok 200 TL ve hesabın %10'u olabilir; `"düz hesap"` sebebiyle aynı indirim yolundan yazılır.
- **Arama ve öteki ekranlar:** Teslim/Bitenler aramada özet gizlenir; "Yeni sıra ver" ikincil ve alttadır; başlat/bitir
  ve arka plan yenilemesi kapalı arama listesini açmaz (açıksa seçili satır kimliğiyle korunur); teslim dönüşünde yazılan
  arama korunur (`sayfaDegisinceAramaTemizlenirMi`); tablo yenilemede odak aynı düğmede (yoksa `#ara`'da) kalır; Yeni
  müşteride arama listesi açılır ve > 4 kartta `"+N kart daha"` yazar. Kasa Tutar sütunu 1366×768'de kırılmaz, sıra para
  kutuları → hareketler/masraf → devir ve ikincil "Gün sonuna git"tir. Yeni müşteri "Ek bilgi" (telefon, SMS, QR) kapalı
  başlar, "Sıraya ekle" geniş ve yapışıktır, sonuç `"Sıra no N · önünde M kişi"` yazar. Canlı sıra "⋯" menüsünde "İptal"
  en altta ≥ 16 px ayrıdır. Üretici kartında borçluda birincil eylem tahsilat, düğme tam genişlik `"X TL tahsil et"`tir.
- **Testler:** `tests/sira_web/yd46_teslim.mjs`, `tests/sira_e2e/e2e_yd46.mjs`. Göç yok, `cloud/` ve `app/` değişmedi.
- **Denetimde eklenenler:** Tahsilat yazıldıktan sonra liste yenilenirken düğme kilitli kalır (ikinci dokunuş ikinci
  tahsilat açıyordu). Elle indirim varken yuvarlama önerilmez. Ödeme kayıtları yüklenmeden sıkım fişi basılmaz. Düğmesi
  değişen satırda odak satırda kalır, sonraki işlemin düğmesine geçmez. Sıraya bağlı olmayan sonraki ödeme fişte
  "Sonradan hesaba ödenen" yazar.

## YD48 · Teslim düzeni, bidon kutusu ve kendiliğinden üretici kartı (zs-92)

- **Ödeme:** Tamamı nakit / veresiye üstte, yuvarlama ve İndirim sabit yerde, dört kutu altta. "Kalanı buraya" yalnız
  kısmi ödemede görünür. Özet "X TL kaldı / fazla girdiniz" der. "Parayı kaydet, yağı sonra ver" eski "Yalnız kaydet"tir.
- **Bidonlar (`bidonBilgisi`):** Müşteri getirdi (`sira.bidon_adet`), dolan ve fabrikadan alınan (`sira_dolum`) hep
  görünür; dolan getirilenden fazla ve fabrikadan 0 ise uyarır, engellemez. Muhasebeci adet ve tutarı düzeltebilir.
- **Yağcı Y2 (`yesilBidonSorusu`):** Getirilen sayı yazılmamışsa ve yeşil bidon satılıyorsa "Kaçı fabrikadan?" cevabı
  zorunludur; `yesil_fabrika_adet` alanına yazılır. Yeni sütun yok, yağcı fiyat görmez.
- **Üretici kartı (`teslimKartSecimi`, `teslimKartiAc`):** Birebir ya da benzer kart yoksa kart ancak kayıt düğmesine
  basınca, `yeniOp` ile bir kez açılır. İşlem kimliği ad ve köye bağlıdır; ad değişirse yeni kimlik üretilir.
- **Teslim listesi:** 768–1199 px'te satır ızgaradır (ad ve "Teslim et" hep görünür); sonuç "80 lt · 1.600 TL".

## YD49 · Fabrikanın kendi bidon ve kapları (goc-bidon.sql, zs-93)

- **Tablolar:** `bidon_tur` (ad, litre, fiyat, sınır, satışta mı, `eski_tur`), `bidon_foto` (en çok 60 KB, ayrı istek),
  `sira_bidon` (sıra + tür: getirilen, dolu, yarım, fabrikadan ve o andaki litre). `ambalaj_hareket.tur_id` yeni türü
  taşır; bakiye anahtarı `K<id>`. Göç bugünkü teneke, 5 lt ve yeşil bidonu birer tür yapar; eski sütunlarla tetikleyici eşitler.
- **Göç yokken** bütün ekranlar zs-92 gibi çalışır (`gocBidonVar`, yok bilgisi 60 sn tutulur).
- **Kurallar:** Litre birimdir. Fiyat boşsa yalnız müşteri getirir. Kullanılan türün litresi değişmez, tür silinmez, kapatılır.
  Yağcı, kantar ve havuz cihazına fiyat gitmez. Fotoğraf tarayıcıda küçültülüp yeniden kodlanır (konum bilgisi kalmaz).
- **Teslim:** Kap hacmi yağdan büyük olabilir; dağıtımda teslim edilecek yağla sınırlanır (`turAmbalaj`). Ad, litre, adet ve
  tutar şifreli cari satırındadır; yeniden basılan fiş oradan okur.
- **Uyarı:** Yeni tür sınırın altına inince `STOK_UYARI` yazılır (`olay.kasa_id = −1000 − tür no`).
- **Test:** `EK_GOC=goc-bidon.sql` ile eski uçtan uca senaryolar göç uygulanmış veritabanında da koşulur.

## YD50 · TEST70 bulut raporu düzeltmeleri (zs-94)

- **Üretici kartı (`teslimKartSecimi`):** Başka anahtarla yazılmış, okunamayan kartlar kendiliğinden kart açmayı artık
  durdurmaz. Listede okunan hiç kart yoksa (anahtar yanlış olabilir) kart açılmaz, eskisi gibi sorulur.
- **Stok (`kapStokMetni`):** Teslimde stoktan çok bidon yazılınca uyarı çıkar, teslim sürer. Alımı hiç girilmemiş türde ya da
  stok okunamadığında uyarı yoktur. Kritik sayısı menüyle aynı kaynaktan (`uyari`) gelir.
- **Yağcı:** Yarım litre kabın litresine ulaşırsa "tutuyor" yazmaz (sunucu zaten reddediyordu). Bir kapta yarım yazılınca
  öteki yarım kutuları kalkar. Eski günden kalan işte günü yazar.
- **Ofis:** Yeni müşteri eklenince süzgeç ve arama sıfırlanır. Tamamı kart düğmesi; seçili olan `aria-pressed` ile koyudur.
  Bidon fiyatı değişince ayrı iz satırı yazılır (`islem = kap_fiyat`, eski ve yeni kuruş).
- **Bilerek bırakılan:** zs-93'ten önce yağı girilmiş bekleyen işler eski teslim ekranıyla açılır.

## YD51 · Fişte yağ dağıtımı (zs-95)

- Fabrikadan alınan bidona giren litre de "YAĞ DAĞITIMI" altında yazar; satırların toplamı teslim edilen yağdır. Değer
  saklanmaz, fiş basılırken hesaplanır; eski kayıtların yeniden basımında da çıkar.

## YD52 · İptal edilen cihazlar (zs-96)

- Ayarlar'da iptal edilen cihazlar katlı "İptal edilen cihazlar (N)" altındadır. Deneme satırları
  `goc-iptal-cihaz-temizle.sql` ile silinir; oturumları kalır ki eski tablet açılınca CIHAZ_IPTAL alıp anahtarını silsin.

## YD53–57 · Ofis düzeni (zs-97)

- Menü: "Günlük iş" ve "Para" hep açık; "Müşteri ve stok", "Rapor ve işletme", "Yönetim" katlanır (seçim `zd_menu_<grup>` ile cihazda saklanır). "Gösterge paneli"nin adı "Ana sayfa"; üstte hatta / sıradaki / teslim bekleyen kartları (`sabahKartlari`).
- Kasa: "Dünden kalan para" en üstte; yazılınca kapanır, "Düzelt" ile açılır. Yazılmadıysa kart "Bugünkü nakit" der. Masraf türü seçilmeden kayıt yapılmaz.
- Teslim: 1201 px ve üstünde "Tamamı nakit / kart / veresiye" düğmeleri hesap özetindedir. Yeşil bidon ve yuvarlama hep görünür; ödeme bidonların üstüne çıkmaz.
- Teslimi geri alma sorusu ödeme türünü ve tutarı söyler (`teslimGeriSorusu`).
- Kantar: plaka ve brüt yan yana; yapışkan kaydet satırı yalnız `.kantar-giris-alt` içinde hareket eder, kutuları örtmez. 700 px ve altında yapışkan değildir.
- Bildirimdeki "Yağı yaz" sayfa açıldıktan sonra ilgili sıranın yağ kutusuna odaklanır (`bitenYaginaOdaklan`).
- Sınama: `tests/sira_e2e/e2e_yd53.mjs`.

## YD58, YD59, YD61 · Kâtip testi düzeltmeleri (zs-98)

- Teslimde kart yalnız isimle bulunduysa sorulur ("Bu müşteri hangisi?"); seçilmeden teslim kapalı, önceki bakiye hesaba girmez. `sira.uretici_id` varsa soru yok.
- Yeni müşteride isteğe bağlı "Köy": aynı ad ve köyde kart varsa bağlanır, yoksa şifreli kart açılır; sıraya yalnız `uretici_id` gider. Kasa kapalıyken ve çevrimdışıyken kutu gizlidir.
- `ayniAdSorusu`: köyler farklıysa "Başka kişi, yeni kart aç" öne çıkar. Aynı adlı sıralarda köy adın altında yazar (`siraKoyleri`).
- Sıra iptali ayrı onay düğmesiyle; çift tık iptal etmez. F2 Kantar dahil Yeni müşteri açar; yarım teslim ya da satır formu varken uyarır.
- Borç yaşı fabrika gününe göre sayılır. Alımı girilmemiş bidonda satış uyarısı çıkar, teslim engellenmez.
- Sunucu: `semaHazirla` süren taramayı istekler arasında paylaşmaz (`tests/sira_worker/sema_paylasim.mjs`). 26 Aralık S-101 kesintisinin sebebi kanıtlanmadı; bu, olası sebeplerden birini kapatır.
- Sınama: `tests/sira_e2e/e2e_yd58.mjs`.

## YD62 · Kontrol raporu düzeltmeleri (zs-99)

- `tutarOnayla`: ikinci onay ayrı "Evet, … kaydet" düğmesidir; ilk düğmenin yerine "Vazgeç, düzelteyim" gelir. Enter ve çift tık onay sayılmaz. Tahsilat, hızlı masraf ve diğer giriş aynı yardımcıyı kullanır.
- Bitenler: eski borç varken alınan para gösterimde önce o işe sayılır (`buIsVeresiyeKurus`). Cari ve kasa hesabı değişmedi.
- Teslim: eski borç varsa "Yalnız bugünkü / Eski borçla birlikte" seçilir; başlangıç birlikte. "Tamamı havale" eklendi.
- Yeni müşteri: sıra İsim → Köy → Kasa. İsim önerileri ok tuşları ve Enter ile seçilir, Tab sırasına girmez.
- Geldiği yere göre raporda yer yazılmamışsa bağlı kartın köyü tarayıcıda çözülüp kullanılır.

## YD63 (zs-100)

- Masraf ve diğer girişte Kaydet’in yerine Vazgeç gelir. Tahsilat uyarısı için yer ayrılır. Hat düğmeleri işlemden sonra 700 ms korunur.
- Yeni müşteride Kapat formu temizler, kart seçimi özeti yeniler. Aynı adlı müşterilerin köyü yalnız tarayıcıda çözülen karttan gösterilir.
- Teslim özetinde eski borç ayrılır. Bitenler’de borcu kapanan işin rozeti güncellenir. Yer raporunda kart başına bir müşteri, kartsız her iş ayrı sayılır. Hesaplar değişmedi.

## YD65 · Makine gözleri

- YD65 için `goc-goz-panel.sql` uygulanır. Güncel göç sırası YD68-A bölümündedir. `goz_ayar` fabrika ayarını, `sira_goz` gözün sıra ve başlangıç zamanını tutar.
- Göz yalnız bağlı sıra `isleniyor` durumundaysa ve `baslama` eşleşiyorsa doludur. Başlat öncesinde sıra kimliğiyle alınan seçim, liste yenilendikten sonra kullanılır. Boş bırakılan elle seçime öneri yazılmaz.

## YD64 · Kısa kontrol (zs-101)

- Tahsilat formu açıldıktan sonraki 700 ms boyunca tıklama ve Enter kayıt yapmaz. Hat kilidi 700 ms sürer, düğmeleri yenileyen zamanlayıcıya 50 ms pay eklenir.
- Teslimde uyarı için yer ayrılır. Geniş ekranda ödeme seçenekleri ve eski borç satırı için hesap özeti düzenlendi. Raporlardaki “Gelen iş” iş sayısını, yer tablosundaki “Müşteri” kişi sayısını gösterir. Hesaplar değişmedi.

## YD66 · Malaksör (zs-102)

- Açık ayarda geçerli gözün bitişini sunucu etkin başlangıca sıkım süresini ekleyerek bulur. Göz ve Canlı sıra aynı yuvarlanmış saati gösterir. 304 yenilemesinde ham bitiş korunur. Arada saat gizlenir.
- Panel bitişi son işten önce olamaz. Bekleyenler ve yeni müşteri için kapasiteye dayalı kuyruk hesabı sürer.
- Göz seçimi müşterinin satırında yapılır. Sınır aşımı uyarı verir. Düzenleme boyunca hat düğmeleri kapalıdır. Kaydet cevabından veya Vazgeç’ten sonra 700 ms kilit uygulanır.

## YD67 · Gözsüz işin bitiş saati (zs-103)

- Malaksör açıkken işlenen her işin ham bitişi etkin başlama + sıkım süresidir. Sonradan göz seçmek saati değiştirmez. 304 yenilemesi aynı ham bitişi kullanır.
- Arada tahmin gizlenir. Bekleyenlerin başlangıcı ve yeni müşteri saati kapasiteye göre hesaplanır. Ayar kapalıysa veya göç yoksa iş bitişinde de kapasite kullanılır.

## YD68-A · Her gözün kendi saati

### Göç ve geri dönüş

1. Yedek alıp aktif atamaları fabrika, sıra, başlama ve göz numarasıyla karşılaştırmak için kaydet. Yazıcıları geçiş sırasında durdur.
2. Mevcut kurulumda önce `goc-durakla.sql`, `goc-durakla-2.sql` ve `goc-goz-panel.sql` ön koşullarını doğrula. ETag için `goc-sorgu-yuku.sql` hazır olmalı. Eksik göçleri tamamla.
3. `goc-goz-akis.sql` dosyasını bir kez uygula. Kısmi uygulamada sütunları ve iki indeksi denetleyip yalnız eksik adımları tamamla. Yeni kurulumda `schema.sql` göz tablolarını içerir. Göz göçlerini tekrar uygulama. `sira.durak_ms` için yine `goc-durakla-2.sql` gerekir.
4. Güncel Worker'ı şema önbelleği yenilenecek şekilde başlat. Malaksör ayarı zaten açık olan fabrikalarda geçiş hemen etkilidir. İlk `/gun` isteğini ETag göndermeden yapıp atamaları karşılaştır. Geri dönüş için ayarı kapat, tabloları koru. Eski Worker'a dönmeden önce açık gözleri uzlaştır.
5. `goc-sifirla-ortahan.sql` yalnız pilot öncesi deneme verisini siler. Bu betik artık göz akışı göçünü gerektirir ve geçişin parçası değildir.

### İşlem ve saat

- Ofis ve havuz cihazı `POST /api/yaghane/sira/:id/goz/{doldur,bosalt,geri}` uçlarına `op_id`, `baslama`, `goz_no` yollar. Destek giremez. Havuz cihazı işi bitiremez. Göç eksikse yeni uçlar 503, ayar kapalıysa 409 verir. Mevcut PUT listedeki gözleri korur, çıkarılanları geri alınmış sayar.
- Aynı fabrika ve aynı başlangıçtaki işlenen iş gözü tutar. Bitirme ve iptal atamayı yerinde bırakır. Yeniden dolumda eski kapanış saati `sira.bitis` olur. Başlatması geri alınan işin eski ataması geçmiş üretmez.
- Boşaltılan çevrim `bosaldi` olarak sayılır. Son dolumu veya boşaltmayı 30 dakika içinde geri almak mümkündür. Boşaltma geri alınırsa ilk saat ve ara bazı döner. Geçmişte neden `geri` olur ve `bosaltma_geri_ms` ikinci geri almayı engeller. Geçmişte yalnız kimlikler, göz numarası, saatler, ara süresi ve neden tutulur. Sıra silinince yabancı anahtar geçmişi de siler.
- Ham bitiş, doluma sıkım süresi ile dolumdan sonraki ara toplamı eklenerek bulunur. Eski NULL dolumda başlangıç kullanılır. Arada dolum yapılırsa o ana kadar işle örtüşen ara baza girer. Açık arada bitiş gösterilmez.
- Plan `max(1, round(kg/hedef_kg), ceil(kg/en_cok_kg))`. Açık gözler ve gerçek boşaltmalar plana ulaşınca son açık gözün olgunlaşması işin bitişidir. Açık göz yoksa saat yine boştur. Panel yalnız bilinen bitişleri ve varsa bekleyenlerin kuyruk sonunu kullanır. Bekleyen ve yeni müşteri hesabı değişmez.
- `/gun` geçmiş sayımını yalnız ayar açıkken işlenen iş varsa atama sorgusuyla birlikte okur. İşlenen satırda `asama`, `goz_plan`, `goz_dolum` ve `goz_bitis_ms` bulunur. Çiftçiye yalnız kendi aşaması ve varsa yuvarlanmış bitişi gider. İstemci panelinin zs-103 sürümü 304 sonrası boş saati yeniden hesaplayabilir. Panel güncellemesine kadar bu sınırlamayı dikkate al.

## YD68-B · Havuz ve malaksör (zs-104)

- Önce değişiklikler `main` dalına gönderilir. YD68-A geçiş kontrollerinden sonra `goc-goz-akis.sql` göçü uygulanır. Şema önbelleği yenilenir ve açık fabrikada tam `/gun` yanıtında `goz.akis: true` doğrulanır. Sonra yayın dalına gönderilir.
- Ayar açıkken işlenen müşteri olmasa da göç bilgisi gelir. Göç yoksa panel güncelleme bekler. Havuza alma ve sıkımı bitirme sürer. Ayar kapalıyken eski istasyon göz sayısı korunur.
- Havuzcu girişte göz seçmez. Ofis, her dolumu ve boşaltmayı ayrı kaydeder. Son açık gözde operatör işi bitirebilir veya yeni göz için havuzda bırakabilir. Plan yalnız tahmindir.
- Göz işlemleri internet ister. Belirsiz yanıtta aynı işlem kimliğiyle tekrar sorulur. Çakışmada liste yenilenir. Hat işlemlerinin mevcut saha ve havuzcu kuyrukları korunur.
- 304 yenilemesinde bilinmeyen bitiş boş kalır. Gösterilen iş bitişi en erken şu andır. Gözün kendi sayacında ham saat korunur.

## YD69 · Malaksör usta ekranı (zs-105)

- Bekleyen işin panel bitişinde en az bir sıkım süresi ayrılır. Başlama ve yeni müşteri saati kapasiteyle hesaplanır. 304 aynı hesabı kullanır.
- Malaksör istasyonu açık ayarda seçilir. Kilitli havuz cihazında yalnız Havuz ve Malaksör arasında geçilir. Tablet, seçimi ve göz başına son ses verilen dolumu yerel tutar.
- Ofis ve usta aynı göz isteklerini, kilidi, işlem kimliğiyle tekrarı ve 12 saniyelik geri alma bandını kullanır. Usta ekranında bağlantı yokken işlem yapılmaz.
- YD68-A’daki havuz cihazı bitirme kısıtı daraltıldı. Sunucu yalnız açık ayarda, en çok bir açık gözü olan iş için işlem kimliğini ve varsa sayısal başlama ile kilo kontrolünü kabul eder. Yeni rol veya şema değişikliği yoktur.

## YD70-A · Havuz cihazında isim ve veri sınırı (zs-106)

- Yalnız havuz cihazının günlük yanıtı iç içe izin listesiyle kurulur. Sıra satırındaki `kasa` kap adedidir. Mali bilgiler, üretici bağlantısı ve iletişim ayrıntıları gönderilmez. Kod ve token yerel fiş eşleşmesi için kalır. Sıra ve göz işlemlerinin kayıtlı yanıtları da süzülür.
- Havuz ETag’inde `h1` veya anahtarlı cihazda `h1a` vardır. İlk açılışta eski geniş havuz listesi silinir. `havuz_bicim: 1` taşıyan yeni liste çevrimdışı okunur. Geçişten sonraki ilk tam okuma bağlantı ister. Göç ve ek günlük sorgu yoktur.
- Yeni davet kantar gibi şifreli zarf ve doğrulanmış iz ister. Zarfsız onay 400 döner. Onaylanmış havuz davetinde cihazın kayıtlı bayrağı kullanılır. Anahtarsız cihaz sıra numarasıyla çalışır ve yeni davet yönlendirmesi gösterir.
- Ad, plaka ve yer tarayıcıda çözülür. Usta ekranında boş göz kartı pasifse nedeni görünür. Telefonda gözler başlıktan bağımsız kayar. Başlatma, geri alma, göz ve bitirme uçları değişmedi.

## YD70-B1 · Malaksörde "Yağa ver" adımı (zs-107)

- **Göç (`goc-havuz.sql`, `goc-goz-akis.sql` sonrası):** `sira.dokuldu_ms`, `sira.havuz_rev` (YD70-B2 için hazır, bu turda kullanılmaz), `sira_goz.yag_ms` ve `goz_gecmis.yag_ms` eklenir; `schema.sql` eşitlenir. `sema.mjs` → `gocGozYagVar` hazır kontrolü göç yokken ya da yarımken hiçbir sorgunun `yag_ms` sütununa değinmemesini sağlar; eski uçlar aynen sürer ve ekranda "Yağa ver" görünmez.
- **Sunucu (`goz.mjs`, `gozAkis.mjs`, `cihaz.mjs`, `havuz.mjs`):** `POST /api/yaghane/sira/:id/goz/yag { op_id, baslama, goz_no }` ofis ve havuz cihazlarına açıktır; destek giremez. Aynı fabrikada aynı anda tek yağa giden göz kuralı D1 batch içinde sınanır: yarışta biri kazanır, diğeri `409 YAG_DOLU` ve `dolu_goz_no` alır. Bitmiş, iptal edilmiş ya da başlatması geri alınmış işin eski `sira_goz` satırı dekantörü dolu göstermez. `bosalt` hem `yag_ms` dolu hem boşken çalışır ve `yag_ms`'yi `goz_gecmis`'e arşivler. `geri`, yağa giden gözde yalnız `yag_ms`'yi temizler (dolum ve `dolum_ms` kalır; çift dokunan ikinci `geri` dolumu silmez); boşaltma geri alınınca `yag_ms` geri gelir, arada başka göz yağa gidiyorsa `yag_ms`'siz döner; 30 dakika ve son çevrim kuralları sürer. `PUT /goz` ve `doldur` yeni çevrimde `yag_ms` boş başlatır, dokunulmayan gözün `yag_ms`'sini korur. `tahmin.mjs`, göz sayımı, bitirme ve iptal değişmez. `/gun` `goz.yag: true` ve `goz.atama[].yag_ms` ek D1 sorgusu olmadan döner (`havuz.mjs` izin listesinde `yag`, `yag_ms` ve `dolu_goz_no` vardır).
- **Usta ve ofis ekranı (`gozPanel.js`, `gozHesap.js`, `stil.css`, `panel.css`):** Göç hazırken süresi dolmuş dolu gözde ana düğme `"YAĞA VER"`, küçük ikincil `"Boşaldı"`; süresi dolmamışta ana düğme bugünkü gibi, küçük ikincil `"Yağa ver"` (`"Süresi dolmadı. Yine de yağa verilsin mi?"` onayıyla). Yağa giden göz yağ renginde (`#f6f7d6`, `#8f9a12`, `#33380a`), `createElementNS` satır içi akan yağ SVG'si ve yalnız `transform`/`stroke-dashoffset` CSS animasyonuyla (`prefers-reduced-motion` açıkken durağan dolu çizim, kalıcı kart/SVG ile dakika geçişinde başa sarmadan) `"Yağa gidiyor · N dk"` ve `"BOŞALDI"` gösterir; `"Süresi doldu"` sarısı ve sesi bu gözde susar. Başka göz yağa gidiyorken `"YAĞA VER"` basılınca `"N. göz boşaldı mı?"` sorulur; `"Evet, boşaldı"` boşalan göz işin son gözüyse mevcut son göz sorusunu atlamaz, ardından önce boşalt/bitir, yalnız başarıda ayrı `op_id` ile `yag` yollar (ikinci hata verirse birinci tekrarlanmaz). Üstte `"Yağa giden: <ad> · göz N"` satırı telefonda `"Göze giden"` ile birlikte sabit kalır.
- **Diğer ekranlar:** Dolum (yağcı) istasyonunda yalnız yağa giden göz varken üstte sakin `"Şu an yağı gelen: <ad> · göz N"` şeridi görünür (fiyat/kişisel sınır korunur). Çiftçi takip ucu (`/api/sira/:token`) yalnız kendi gözü için doğru/yanlış `yag_akiyor` döner ve sayfada `"Yağınız akıyor"` yazar (yeni bildirim/SMS yok). TV değişmez.

## YD71 · Açılış ekranı ve tek ofis paneli (zs-108)

- **Havuzcu erken açılış (`havuzcu.html`, `js/havuzcuAcilis.js`, `cihaz.css`):** `cihaz.css` sayfada baştan yüklüdür; `<head>` içindeki modül olmayan `havuzcuAcilis.js` ilk boyamadan önce `zs_cihaz_rol`'ü okur. Kilitli `havuz`/`dolum` cihazında `cihaz-oturumu`, `cihaz-rol-*` ve `acilis-bekliyor` sınıflarını koyar; istasyon çizilene kadar yalnız sade açılış ekranı görünür (`"Havuz ekranı açılıyor…"`, kayıtlı `zd_istasyon === "malaksor"` ise `"Malaksör açılıyor…"`, dolumda `"Yağcı ekranı açılıyor…"`), liste ve düğmeler hiçbir an görünmez ve dokunulmaz. 10 sn'de çizilemezse aynı ekranda `"Açılamadı. İnterneti kontrol edin."` ve yalnız sayfayı yenileyen `"Yeniden dene"` düğmesi çıkar; geç gelen başarılı çizim hatayı da kaldırır. Parolayla giren normal havuzcuda ve `destek: true` oturumunda bugünkü liste ekranı korunur; normal havuzcuda ilk veri gelene kadar kutularda `"Yükleniyor…"` yazar.
- **Ofis tek görünüm ve açılış (`ofis.html`, `js/gorunum.js`, `panel.css`, `js/panel.js`):** Yeni panel tek görünümdür; `gorunum.js` her zaman `yeni-panel` sınıfını koyar, eski `zd_gorunum` ve `zs_gorunum` kayıtlarını sessizce siler ve `?gorunum=eski`'yi yok sayar (`?gorunum=yeni`, `#` sayfaları, kantar kilidi ve saha modu `?saha=` / `zd_saha_modu` korunur). 3 sn yedeği kaldırıldı; `panel-hazir` gelene kadar `body visibility: hidden` üzerinde görünür `"Panel açılıyor…"` ekranı ve 10 sn zaman aşımında hata + `"Yeniden dene"` gösterilir. Kullanım kartından `"Yeni panel görünümü (deneme)"` düğmesi ve açıklaması kaldırıldı; kişisel veri ve saklama süresi paragrafı değiştirilmedi.
- **Malaksör kartı (`stil.css`):** Usta ekranında `"Yağa gidiyor · N dk"` yazısı 393 px telefonda üç haneli dakikaya kadar (`>= 14 px`) tek satır kalır.
- **Eski sürüm geçişi:** Yeni HTML + eski JS karışımında `havuzcuAcilis.js` `istasyon-acik` / `yagci-istasyon-acik` / `nobet-ekran-acik` gözlemleyerek ve `gorunum.js` mevcut `panel-hazir` kuralıyla ekranı serbest bırakır; eski HTML + yeni JS karışımında `#acilis-ekran` gerekirse JS tarafından kurulur ve boş ekranda kalmaz. Sunucu (`cloud/`), veritabanı, göç ve API değişmez.

## YD70-B2 · Havuz ve boş tartım (zs-109)

- Sabit başlangıç ve iki havuz sütunu hazırsa gün sorgusu aynı okumada işaret zamanını ve sayacı taşır. Ofis ve havuz görevlisi için POST `sira/:id/dokuldu` ve `dokuldu/geri` aynı işlemde koşullu işlem kaydı, satır ve veri sürümünü yazar. Başlatma ve başlatmayı geri alma sayacı artırır. İşaret işi bitirmez. Geri alma teslim veya iptale kadar en çok 30 dakika sürer.
- Okutma ekranı birden çok adayda seçim ister. Bağlantı yoksa yalnız mevcut başlatma kuyruğu çalışır. K1 ve ofis kantarı işaretli darasız satırları çağırır. K4 yalnız tek eşleşmede onaylı kayıtlı boşu ELLE kaydeder. Dara yazımı görülen brüt ve boş dara koşulunu korur.

### Brüt gösterimi ve göz planı

- Brüt mevcut ve dara boşsa satır gerçek brütle gösterilir. Sıfır dara geçerlidir. Web tarafında tek ölçüt `satirDaraBekliyorMu` olup `kabulHesap.js` üzerinden de kullanılabilir. Çiftçi takibinde yalnız kendi bekleyen brütü eklenir. Maskeli liste bu bilgiyi döndürmez.
- Göz akışı açıkken net bekleyen işte plan ve bitiş saati yoktur. Fiilî dolum ve göz saatleri korunur. Dara gelince yeni plan güncel netten hesaplanır. Döküldü işareti aracın boşaldığını bildirir. Planı eksik iş başlama sırasını korur. İlk aday hem işaretli hem netsizse ve başka aday varsa usta veya ofis göze girecek işi seçer. Tek aday otomatik seçilir. Elle seçim aynı adaylarla dolum ve liste yenilemelerinde korunur. Kuyruk tahmini ve ücretin hesaplandığı kayıt kilosu değişmez.

## YD70-C · Havuz ekranında isimli canlı liste ve tablet yerleşimi (zs-110)

- **İsimli canlı liste (`okutmaHesap.js`, `istasyon.js`, `stil.css`):** Kilitli havuz cihazı ve serbest havuz istasyonunda ana ekran "Şimdi havuzda" (boşsa "Havuz boş · Aşağıdan sıradakini alın"), "Sıradaki"/"Seçilen" (havuz boşken yeşil ana, doluyken ikincil "Havuza al"), konum sırasıyla "Bekleyenler · N kişi" (aynı adlı satırlarda yer ve plaka; kuyrukta bekleyen başlatma `"gönderilecek"` ve pasif), altta küçük geri alınabilir döküldü işaretleri ve en altta ikincil "Fiş okut ya da kod yaz" (`kod` adımı, "Listeye dön") sırasıyla kurulur.
- **Tek akış ve koruma:** Kart ve liste satırı mevcut `havuzOkut(satir)` akışına girer (önünde kişi uyarısı ve döküldü sorusunda çözülen isimler, havuz seçimi, 10 sn geri al, çevrimdışı kuyruk, `op_id`). Çift dokunuş ikinci başlatma üretmez; dokunma ile gönderme arasında liste değişmişse güncel satırla yeniden karar verilir. Yenilemede (304 ve 200) satırlar kimlik/imzayla yerinde güncellenir; seçim, kaydırma ve açık soru korunur; anahtarsız ya da çözülemeyen adda `"Sıra N · Kod XXXX"` yazılır ve geç çözülen isim satırı oynatmaz.
- **Klavye tipi QR okuyucu:** Ana ekranda odaklanan metin kutusu yoktur (ekran klavyesi açılmaz); `document` `keydown` dinleyicisi hızlı karakter akışını `Enter`'da yakalayıp `okut()` yoluna verir. Dolum/yağcı istasyonu, parolalı havuzcu Liste ekranı ve göz ayarı kapalı fabrika akışı değişmez.
- **Tablet (genişlik ≥ 760 px ve göz akışı açık):** Solda havuz ekranı, sağda mevcut malaksör usta ekranı bağımsız kayan iki sütunda aynı anda görünür; Havuz/Malaksör geçiş düğmeleri gizlenir; `gozPanel.js` tek usta örneği, tek zamanlayıcı ve tek `window` dinleyici çiftiyle çalışır. Yatay 1280×800'de 8 göz 4×2, dikey 800×1280'de 2×4 yerleşir ve ayarlı göz sayısına uyar. Daralma/döndürmede açık soru, seçim ve gönderilen işlem kaybolmaz; soldaki soru sağda ustanın çalışmasını durdurmaz. Göz ayarı kapalıysa tablette ortalanmış geniş havuz ekranı görünür; YD71 açılış ekranı tablette de doğru kapanır. Sunucu (`cloud/`), göç ve API değişmez.
