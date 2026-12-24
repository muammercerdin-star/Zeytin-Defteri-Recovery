# Yağhane sırası — kurulum ve dağıtım (İP9-A)

Bu rehberdeki adımları **sen** uygularsın. Geliştirme oturumu canlı veritabanında SQL çalıştırmadı, Cloudflare'e
dağıtım yapmadı, DNS'e dokunmadı ve Cloudflare API anahtarı istemedi. Cloudflare menü adları zamanla değişebilir;
gördüğün ad farklıysa en yakın karşılığını seç.

**Adres:** `https://sira.zeytindefteri.tr` (çiftçi linki `sira.zeytindefteri.tr/<token>`, panel
`sira.zeytindefteri.tr/yaghane`). Web Tezgâh'ın `web.zeytindefteri.tr` adresine ve Pages projesine dokunulmaz.

**Yayın sırası (AGENTS.md):** önce 1.6.0 Play'e çıkar ve site 2.5 yayınlanır; pilottan **önce** yasal metin 2.6
(`work/ip9-hukuk`) sitede yayınlanır. Pilot fabrikada kullanım 2.6 sitede görünmeden başlamaz.

## 0. Ön kontrol (2 dakika)

1. Cloudflare panelinde `zeytindefteri.tr` alanı **Active** olmalı (Web Tezgâh'ın `relay.` ve `web.` adresleri
   zaten burada).
2. **DNS → Records** listesinde `sira` adında bir kayıt **olmamalı**. Varsa ne olduğunu bilmeden silme; Custom
   Domain, aynı adda CNAME kaydı varken kurulamaz.

## 1. Veritabanı (D1)

1. **Storage & Databases → D1 SQL Database → Create**.
2. Ad: `zeytin-sira`. Konum ipucu (Location) sorarsa **Eastern Europe** seç (Türkiye'ye en yakın; veri yine de yurt
   dışındadır, KVKK metninde yazıyor). **Create**.
3. Açılan sayfada **Database ID** değerini kopyala (gizli değildir).
4. **Console** sekmesine geç. `cloud/zeytin-sira/schema.sql` dosyasının **tamamını** yapıştır, **Execute**.
   Beklenen: hata yok; **Tables** altında `yaghane, kullanici, sira, kod_yedegi, isabet, gun_ozet, oturum,
   giris_deneme, islem_kaydi, sayac`.

## 2. Wrangler ayar dosyası

GitHub'da (telefon tarayıcısı ya da GitHub uygulaması) `work/ip9-sira-web` dalında:

1. `cloud/zeytin-sira/wrangler.toml.ornek` dosyasını aç, içeriğini kopyala.
2. Aynı klasörde **yeni dosya**: `wrangler.toml`. İçeriği yapıştır, yalnız şu satırı değiştir:
   `database_id = "BURAYA_D1_KIMLIGI"` → 1. adımda kopyaladığın kimlik.
3. Commit. (Bu dosyada gizli bilgi yok; şifre ya da tuz buraya **yazılmaz**.)

## 3. Worker'ı GitHub'dan dağıt

1. **Workers & Pages → Create → Import a repository** (ya da *Connect to Git*). **Worker** seçili olmalı, Pages değil.
2. Depo: `muammercerdin-star/Zeytin-Defteri-Recovery`.
3. Ayarlar:

| Alan | Değer |
| --- | --- |
| Project name | `zeytin-sira` (wrangler.toml'daki `name` ile aynı olmalı) |
| Production branch | `work/ip9-sira-web` |
| Root directory / Path | `cloud/zeytin-sira` |
| Build command | boş |
| Deploy command | `npx --yes wrangler@4 deploy` |

4. **Deploy**. Beklenen: başarılı; `sira.zeytindefteri.tr` için Custom Domain ve sertifika **kendiliğinden**
   oluşturulur (wrangler.toml'daki `custom_domain = true`).
5. Kontrol: **Settings → Domains & Routes** içinde `sira.zeytindefteri.tr` → **Active**. Görünmüyorsa:
   **Add → Custom Domain** → `sira.zeytindefteri.tr` → **Add Custom Domain** (yol ya da `https://` yazma).
6. **Settings → Bindings** içinde `DB → zeytin-sira` ve `ASSETS` görünmeli; **Triggers / Cron** içinde `17 * * * *`.

## 4. Gizli tuz (GIZLI_TUZ)

Elle girişteki "telefonun son 2 hanesi" ve IP özeti bu tuzla HMAC'lenir. Tuz olmadan giriş ve elle giriş **çalışmaz**
(sunucu "Sunucu ayarı eksik" der).

1. Rastgele bir değer üret (en az 32 karakter). Termux'ta: `openssl rand -base64 36`
   (yoksa bir parola yöneticisinin 48 karakterlik rastgele parolası da olur).
2. **Workers → zeytin-sira → Settings → Variables and Secrets → Add**. Tür: **Secret**. Ad: `GIZLI_TUZ`.
   Değer: ürettiğin metin. **Deploy** / **Save**.
3. Değeri bir yere yazmana gerek yok; değişirse yalnız o günün elle giriş özetleri geçersiz olur.

## 4b. Bildirim anahtarı (VAPID) — "sıram gelince haber ver" için (isteğe bağlı)

Çiftçiye sırası yaklaşınca telefonuna bildirim gitmesini istiyorsan iki secret ekle. **Eklemezsen** bildirim özelliği
uykuda kalır (düğme hiç görünmez), sıra sistemi normal çalışır.

1. Anahtar çiftini üret (Termux ya da bilgisayar; Node yeter, paket kurulumu gerekmez):
   ```sh
   cd cloud/zeytin-sira && node vapid-uret.mjs
   ```
   İki satır basar: `VAPID_ACIK_ANAHTAR` ve `VAPID_GIZLI_ANAHTAR`.
2. **Workers → zeytin-sira → Settings → Variables and Secrets → Add**. İki **Secret** ekle:
   - Ad `VAPID_ACIK_ANAHTAR`, değer birinci satır (açık anahtar).
   - Ad `VAPID_GIZLI_ANAHTAR`, değer ikinci satır (**gizli** — kimseyle paylaşma, bir dosyaya yazma).
   - İstersen Ad `VAPID_KONU`, değer `mailto:destek@zeytindefteri.tr` (boşsa varsayılan kullanılır).
3. **Göç:** `cloud/zeytin-sira/goc-bildirim.sql` içeriğini **D1 → zeytin-sira → Console**'a yapıştır, **Execute**
   (yeni `bildirim_abone` tablosu; mevcut veriye dokunmaz). Bu olmadan abonelik kaydedilemez.
4. Deploy zaten GitHub Actions ile olur. Gizli anahtarı sonradan değiştirirsen o ana kadarki abonelikler
   geçersizleşir; çiftçiler "haber ver"e yeniden basar.

Gizlilik: telefonun "haber adresi" yalnız sıra koduna bağlanır (isim/telefon yok), bildirim metni kişisel veri
taşımaz, 24 saatte silinir. iPhone'da bildirim yalnız sayfa Ana Ekrana eklenirse ve iOS 16.4+ ile çalışır;
desteklemeyen telefonda çiftçiye "sayfayı açık tut" denir. Fabrikalar gece de çalıştığı için bildirim 7/24 gider
(gece kuralı yoktur).

## 4c. Duraklatma göçü (arıza / mola)

Ofis ve havuzcu ekranındaki **Duraklat (arıza/mola)** düğmesi için `yaghane` tablosuna bir sütun eklenir.
`cloud/zeytin-sira/goc-durakla.sql` içeriğini **D1 → zeytin-sira → Console**'a yapıştır, **Execute**. Mevcut veriye
dokunmaz; kişisel veri değildir (yalnız duraklatıldığı an). Göç yapılmadan da sistem çalışır; yalnız Duraklat
düğmesi "veritabanı güncellemesi uygulanmadı" der.

## 4d. Kap göçü (kasa / çuval / dökme)

Yeni müşteri formundaki **Nasıl geldi? Kasa · Çuval · Dökme** seçiminin saklanması için `sira` tablosuna bir sütun
eklenir. `cloud/zeytin-sira/goc-kap.sql` içeriğini **D1 → zeytin-sira → Console**'a yapıştır, **Execute**. Kişisel
veri değildir. Göç yapılmadan da müşteri eklenir; yalnız çuval/dökme bilgisi saklanmaz (kasa sayılır).

## 4e. Otomatik SMS (isteğe bağlı, T11)

Üreticinin sırası yaklaşınca ve sıkımı bitince otomatik SMS göndermek istersen:

1. **Göç:** Önce `goc-olay.sql` ve `goc-olay-kod.sql` uygulanmış olmalı; ardından GitHub → Actions → **sira-goc** ile
   `goc-sms.sql` dosyasını uygula (varsayılan kapalıdır).
2. **Sağlayıcı sırları** (**Workers → zeytin-sira → Settings → Variables and Secrets**):
   - Netgsm: `NETGSM_USER`, `NETGSM_PASSWORD`, `NETGSM_HEADER`
   - Mutlucell: `MUTLUCELL_USER`, `MUTLUCELL_PASSWORD`, `MUTLUCELL_ORG`
   - Genel webhook: `SMS_WEBHOOK_URL` (`https://...`), isteğe bağlı `SMS_WEBHOOK_ANAHTAR`
   - İsteğe bağlı harici köprü: `SMS_KOPRU_URL` (`https://...`), `SMS_KOPRU_ANAHTAR` (tanımlıysa Worker düz numara görmez)
3. Ofis yeni panelinde **Ayarlar → Otomatik SMS bildirimleri (deneme)** içinden açılır. Telefon numaraları yalnızca
   üretici onay verirse ve özellik açıkken fabrika anahtarıyla şifreli geçer; SMS gidince, sıra iptal/teslim edilince ya da
   24 saatte otomatik silinir.

## 4f. Uzaktan destek (YD9; isteğe bağlı)

1. **Göç:** GitHub → Actions → **sira-goc** ile `goc-destek.sql` (önce `goc-sms`, `goc-istasyon`, `goc-yetki`, `goc-stok`
   uygulanmış olmalı). Göçten önce D1 → zeytin-sira → **Time Travel** ile geri dönüş noktasını not et (olay tablosu yeniden
   kurulur; satır sayısı bekçisi vardır). Göç yokken her şey bugünkü gibi çalışır.
2. **Destek anahtarı (yalnız sistem sahibi):** en az 32 karakterlik rastgele bir değer üret ve yalnız Worker secret olarak gir:
   `npx wrangler@4 secret put DESTEK_ANAHTARI` (ya da **Workers → zeytin-sira → Settings → Variables and Secrets**, tür
   **Secret**). Değeri hiçbir dosyaya, sohbete ya da depoya yazma; bir parola yöneticisinde sakla. Tanımlı değilse
   `/api/destek/*` 404 döner.
3. **Fabrika izni:** patron, ofis panelinde **Ayarlar → Uzaktan destek erişimi** ile açar (varsayılan kapalı). Kapatınca açık
   destek oturumu hemen düşer.
4. Konsol: `https://sira.zeytindefteri.tr/destek/`.

## 4g. Yağcı istasyonu göçü (YD16; isteğe bağlı)

1. **Göç sırası:** `goc-sms.sql` → `goc-istasyon.sql` → `goc-yetki.sql` → `goc-stok.sql` → `goc-destek.sql` →
   `goc-cihaz.sql` → `goc-kabul.sql` → `goc-arac.sql` → `goc-iz.sql` → **`goc-dolum.sql`** → **`goc-dolum-2.sql`** (YD16.1).
2. Göçten önce D1 → `zeytin-sira` → **Time Travel** geri dönüş noktasını not et (`goc-dolum.sql` içinde `olay` tablosu satır sayısı bekçisi
   `goc_dolum_denetim` ile 28 → 30 koda genişletilir; mevcut satırlar ve kimlikler korunur; `goc-dolum-2.sql` tablo kopyalamaz, yalnız iki `ALTER TABLE` içerir).
3. Göç uygulanmadan da sistem bozulmadan çalışır (`ayar.dolum.goc = false` / `goc2 = false`); göç sonrası `yaghane.yesil_bidon_lt` (55),
   `yaghane.skt_ay` (12) ve `yaghane.bidon_yesil_kurus` (boş = verilmiyor) ofis Ayarlar › **Dolum ve yağ etiketi** kartından ayarlanır.

## 4h. Pilot öncesi düzeltme göçleri (YD17; isteğe bağlı)

1. **Göç sırası:** 4g'deki zincirden SONRA → **`goc-duzeltme-sebep.sql`** (M1: `olay.sebep_sifreli`, şifreli kilo düzeltme sebebi).
   Tablo kopyalamaz; yalnız bir `ALTER TABLE` içerir. İkinci çalıştırma `duplicate column` ile durur, veriye dokunmaz.
   Ardından **`goc-durakla-2.sql`** (M2: `sira.durak_ms`; ön koşul `goc-durakla.sql`). O da tek `ALTER TABLE`'dır, mevcut
   satırlar 0 alır. Uygulanmamışsa "Devam et" bugünkü gibi işlenen satırların başlama saatini ara süresi kadar ileri alır.
2. Göç uygulanmadan da sistem çalışır: kilo düzeltmesi bugünkü gibi yazılır, yalnız sebep iz kaydına girmez (ödemeli kayıtta
   sebep şifreli cari düzeltme satırında yine durur). Ödemeli kayıtta cari düzeltme satırı göç istemez (`cari_hareket` aynen).
3. Canlıda göçler yalnız elle tetiklenen `sira-goc` akışıyla çalıştırılır; Worker'dan ÖNCE uygulanması gerekmez.

## 4i. Kullanılabilirlik paketi göçleri (YD17.1; isteğe bağlı)

1. **Göç sırası:** 4h'deki zincirden SONRA → **`goc-kasa-acilis.sql`** (K1: `kasa_acilis` tablosu, gün içi şifreli açılış devri; `gun_kapanis`'e dokunmaz), ardından **`goc-stok-2.sql`** (K8d: `yaghane.bidon_yesil_esik` + `ambalaj_hareket.tur` içine `BIDON_YESIL` türü; ön koşul `goc-stok.sql`).
2. `goc-stok-2.sql` öncesi D1 → `zeytin-sira` → **Time Travel** geri dönüş noktasını not et (`ambalaj_hareket` satır sayısı bekçisi `goc_stok2_denetim` ile yeniden kurulur, 3 indeks korunur; ikinci çalıştırma ilk `ALTER TABLE` satırında `duplicate column` ile veriye dokunmadan durur).
3. Göçler uygulanmadan da sistem çalışır: `/api/yaghane/kasa-acilis` 503 `GOC_GEREKLI` döner, Kasa ve Gün sonu mevcut önceki kapanış devriyle çalışır; `goc-stok-2.sql` yoksa teslimde yeşil bidon cari satırı yine yazılır, stok düşümü göç sonrası etkinleşir.
4. Canlıda göçler yalnız elle tetiklenen `sira-goc` akışıyla çalıştırılır; Worker'dan ÖNCE uygulanması gerekmez.

## 4j. Destek katmanı (YD18; isteğe bağlı)

Kâtiplerin tek dokunuşla sorun bildirmesi, hazır çözüm kartları, arıza kodları, Cloudflare kota ölçümü ve
Telegram uyarıları için:

1. **Göç sırası:** 4i'deki zincir ve YD17.4 göçlerinden (`goc-hak-tank.sql` → `goc-iz-para.sql`) SONRA
   **`goc-destek-talep.sql`** uygulanır (doğrudan ön koşul: `goc-destek.sql`, çünkü `hata_kaydi` tablosuna
   `ariza_kodu` sütunu eklenir; ayrıca `destek_talep` ve `kota_sayac` tabloları oluşturulur).
   - `olay` tablosu yeniden kurulmaz ve yeni olay kodu eklenmez; talep kaydı `destek_talep`'in kendisidir.
   - Uygulama: `cloud/zeytin-sira/goc-destek-talep.sql` içeriğini **D1 → zeytin-sira → Console**'a yapıştırıp
     **Execute** et (ya da `npx wrangler@4 d1 execute zeytin-sira --remote --file goc-destek-talep.sql`). İlk
     satır `ALTER TABLE` olduğu için ikinci kez çalıştırılırsa `duplicate column` ile veriye dokunmadan durur.
   - Worker'dan önce uygulanması gerekmez: göç uygulanmamışsa ofis/havuzcu paneli durum kartlarıyla çalışır,
     "Destek iste" düğmesi gizlenir ve talep uçları `503 GOC_GEREKLI` döner.
   - Temizlik notu: `destek_talep` 90 gün sonra saatlik temizlikte silinir (deneme fabrika temizliğinde
     temizlenecek tablodur); `kota_sayac` global tablodur, temizlenmez.

2. **Telegram kurulumu (isteğe bağlı):** iki secret tanımlı değilse bildirimler sessizce atlanır, destek
   paneli ve konsol normal çalışır. Etkinleştirmek için:
   - **Bot açma (`@BotFather`):** Telegram'da `@BotFather` sohbetini aç ve `/newbot` yaz. Önce botun görünen
     adını (ör. `Zeytin Destek`), sonra `bot` ile biten benzersiz kullanıcı adını (ör. `zeytindefteri_destek_bot`)
     gir. BotFather'ın verdiği HTTP API belirtecini (`123456789:AA...`) kopyala; hiçbir dosyaya, sohbete ya da
     depoya kaydetme.
   - **`chat_id` öğrenme:**
     - Kişisel sohbet için: yeni açtığın botu Telegram'da açıp `/start` ya da `merhaba` gönder.
     - Grup için (istersen): botu destek grubuna ekle ve grupta `/start@<bot_kullanici_adi>` yaz.
     - Kendi tarayıcında `https://api.telegram.org/bot<BELIRTEC>/getUpdates` adresini aç (`<BELIRTEC>` yerine
       BotFather'dan aldığın belirteç; bu bağlantıyı kimseyle paylaşma). Dönen JSON'daki `"chat":{"id":...}`
       sayısını al (kişisel sohbette pozitif, grupta `-100...` gibi negatif bir sayıdır).
   - **Cloudflare panelinde iki secret ekleme:** **Workers & Pages → zeytin-sira → Settings → Variables and
     Secrets → Add** ile iki **Secret** ekle:
     - Tür: **Secret**, Ad: `TELEGRAM_BOT_TOKEN`, Değer: BotFather'dan aldığın belirteç.
     - Tür: **Secret**, Ad: `TELEGRAM_CHAT_ID`, Değer: öğrendiğin `chat_id` (eksi işareti varsa onunla birlikte).
     - **Save / Deploy**. Bu değerler `wrangler.toml`'a ya da herhangi bir proje dosyasına **yazılmaz**.
   - **Gizlilik ve sınırlar:** Telegram mesajlarında yalnız fabrikanın kısa adı, talep kodu, arıza kodu,
     kategori, saat, durum ve konsol bağlantısı (`https://sira.zeytindefteri.tr/destek/`) yer alır; kâtip
     notu, isim, telefon, plaka ya da tutar gönderilmez. Fabrika başına saatte en çok 20 mesaj gönderilir;
     gönderim hatası kullanıcıyı bekletmez, yalnız `hata_kaydi`'na (`S-102`) düşer.

3. **Arıza kodları kataloğu ve çözüm kartları nerede durur?**
   - Tek kaynak sunucu kataloğu: `cloud/zeytin-sira/src/hataKodlari.mjs`
   - Web tarafındaki bire bir eşleniği: `web/sira/yaghane/js/hataKodlari.js` (ortak testler
     `tests/sira_worker/hata_kodlari.mjs` ve `tests/sira_web/hata_kodlari.mjs` iki kopyanın uyumlu olduğunu
     ve bilinen her sunucu hata adının bir koda eşlendiğini denetler)
   - Kâtibe gösterilen hazır çözüm kartları: `web/sira/yaghane/js/cozumKartlari.js`

## 4k. Sorgu yükü ve özet tabloları (YD18.1)

Sezon boyunca ücretsiz Cloudflare D1 satır okuma sınırında (5.000.000 satır/gün) kalmak için `veri_surum` /
`ozet_surum` + `/gun` `ETag` / `304 Not Modified`, kısmi indeksler ve yazma anında güncellenen özet tabloları
(`sira_gun_ozet`, `tank_bakiye`, `ambalaj_bakiye`) kullanılır.

1. **YAYIN SIRASI (ÖNEMLİ — ÖNCE DAĞITIM, SONRA GÖÇ):**
   - **Adım 1 — Önce yeni kodu (Worker + web `zs-57`) dağıt.** Yeni kod, göçün en son satırındaki
     `goc_durum('sorgu_yuku_hazir')` işareti yoksa özet tablolarını ve 304 yolunu kullanmaz; mevcut eski
     sorgularla bire bir doğru çalışmaya devam eder.
   - **Adım 2 — Sonra `goc-sorgu-yuku.sql` göçünü çalıştır.** Göç önce çalışırsa canlıdaki eski kod özet
     tablolarını güncellemeden kayıt yazar ve özet sessizce geri kalır; bu yüzden göç her zaman **yeni kod
     yayına girdikten sonra** uygulanır. Göç yarıda kalırsa son satırdaki `'sorgu_yuku_hazir'` yazılmaz ve
     sistem bozulmadan eski yolda kalır.
2. **Göç sırası:** 4j'deki **`goc-destek-talep.sql`** göçünden SONRA **`goc-sorgu-yuku.sql`** uygulanır
   (`cloud/zeytin-sira/goc-sorgu-yuku.sql` içeriğini **D1 → zeytin-sira → Console**'a yapıştırıp **Execute** et
   ya da `npx wrangler@4 d1 execute zeytin-sira --remote --file goc-sorgu-yuku.sql`).
   - İlk satır `ALTER TABLE yaghane ADD COLUMN veri_surum ...` olduğu için ikinci kez çalıştırılırsa
     `duplicate column` ile veriye dokunmadan durur. `olay` tablosu yeniden kurulmaz.
   - Sıfır bilgi: özet tablolarında kişisel veri (ad, telefon, plaka, tutar, açıklama) yoktur; yalnız anonim
     işletme sayıları durur.
3. **Kendini düzelten saatlik kontrol (`V-301`):** saatlik temizlik (`17 * * * *`), `'sorgu_yuku_hazir'` varsa
   her fabrika için dün ve bugünün `sira_gun_ozet` satırları ile `tank_bakiye` ve `ambalaj_bakiye` bakiyelerini
   ham kayıtlardan denetler. Özet doğruysa hiçbir yazma yapmaz; tutarsızlık varsa yalnız bozuk satırları
   düzeltir, `veri_surum` ve `ozet_surum`'u artırır, `hata_kaydi`'na `V-301` (`ozet_tutarsiz`) yazar ve
   Telegram'a (fabrika başına saatte en çok 1, kişisel verisiz) haber verir.
4. **Temizlik notu:**
   - Deneme fabrika temizliğine eklenecek tablolar: `sira_gun_ozet`, `tank_bakiye`, `ambalaj_bakiye`.
   - Global tablo, temizlenmez: `goc_durum`.

### 4l. TV'de "adı görünmesin" (YD29)

`goc-sorgu-yuku.sql`den ve yeni kodun yayınından SONRA `goc-ad-gizli.sql` uygulanır (Actions → sira-goc). Kişisel veri yok.

### 4m. "Kim ne yaptı" tam kayıt (YD39)

`goc-iz-para.sql`den ve yeni kodun yayınından SONRA `goc-iz-2.sql` uygulanır (Actions → sira-goc). `olay` tablosu aynı
satırlarla yeniden kurulur; ikinci çalıştırma ilk adımda durur. Deneme temizliğine eklenecek tablo: `silinen_kullanici`.

## 5. Pilot fabrika ve iki kullanıcı (tohum)

Şifre ekrana yazılmadan sorulur, hiçbir dosyaya ve kabuk geçmişine yazılmaz; çıktıda yalnız PBKDF2 özetleri vardır.
Örnek değerler yer tutucudur; gerçek adları sen yaz.

```sh
# Termux (Node yoksa: pkg install nodejs)
set -e; cd ~/zeytin-final-build && git fetch origin && git checkout -B work/ip9-sira-web origin/work/ip9-sira-web
cd cloud/zeytin-sira
node tohum.mjs --fabrika "[FABRİKA ADI]" --kisa ornekyaghane --ofis ofis1 --havuzcu havuz1 > ~/tohum.sql
cat ~/tohum.sql
```

- `--kisa`: çiftçinin elle girişte yazacağı kısa ad (küçük harf/rakam, örn. fabrikanın kısa adı). Fişe yazılır.
- Şifreler en az 10 karakter. Ofis ve havuzcu şifreleri farklı olsun.
- `cat` çıktısındaki üç satırı **D1 → zeytin-sira → Console**'a yapıştır, **Execute**. Sonra dosyayı sil:
  `rm ~/tohum.sql`.

## 6. Deneme (pilot öncesi, 10 dakika)

1. `https://sira.zeytindefteri.tr/api/saglik` → `{"ok":true}`.
2. Bilgisayarda `https://sira.zeytindefteri.tr/yaghane` → ofis kullanıcısıyla giriş → **Fabrika anahtarı oluştur**.
   Gösterilen **parolayı kâğıda yaz** ve kasada sakla (kaybolursa o günün isimleri okunamaz; sıra çalışır).
3. Havuzcu telefonu: ofis ekranındaki **QR'ı telefonun kamerasıyla** okut → açılan sayfada havuzcu kullanıcısıyla
   giriş. Sarı "anahtar yok" uyarısı görünmemeli. (QR olmazsa parolayı elle yazar.)
4. Havuzcuda **+ Yeni müşteri** → isim "Deneme", kendi telefonun, kasa 1, kilo 100 → **WhatsApp'la gönder** →
   gelen linki **başka bir telefonda** aç: "Sıranız …", isim **görünmemeli**.
5. Havuzcu telefonunu **uçak moduna** al → bir müşteriye **Başlat** → üstte "Çevrimdışı, 1 işlem bekliyor" →
   uçak modunu kapat → birkaç saniyede "● Bağlı".
6. **Ekrana yansıt (TV)** sekmesi: isimler varsayılan olarak "Deneme K." gibi kısaltılmış (istenirse bu TV tarayıcısındaki Ayarlar'dan tam ad açılabilir), kantarlı kayıtlarda NET kilo gösterilir; kasa ve telefon görünmez.
7. `https://sira.zeytindefteri.tr/bul/?f=ornekyaghane` → kod + telefonunun son 2 hanesi → kendi sıra sayfan.
8. Deneme kayıtlarını bırakabilirsin (24 saatte isimler, 90 günde satırlar kendiliğinden silinir).

## 7. Pilotta ölçülecekler

- **Giriş süresi / işlemci sınırı:** Ücretsiz planda istek başına 10 ms işlemci süresi var; şifre özeti (PBKDF2,
  100.000 tekrar) bu sınıra yakın olabilir. Ölçmek için: **Workers → zeytin-sira → Metrics → CPU time** (giriş
  istekleri) ve ofis panelindeki "Son giriş süresi". Girişte "Sunucu şu an cevap vermedi" görülürse tekrar sayısı
  düşürülerek yeniden tohum üretilir (`node tohum.mjs … --tekrar 50000`); tekrar sayısı her özetin içinde saklı
  olduğu için eski şifreler bozulmaz. Oturum 30 gün sürdüğü için giriş seyrektir.
- **Günlük istek:** ofis panelinde "Bugünkü API isteği: … / 100.000". Statik sayfalar sayılmaz; çiftçi sayfası yalnız
  ekrandayken dakikada bir sorar.

## 8. Komut satırından (isteğe bağlı, bilgisayar ya da Termux)

GitHub bağlantılı dağıtım yerine Wrangler ile:

```sh
cd cloud/zeytin-sira
npx wrangler@4 login
npx wrangler@4 d1 create zeytin-sira            # çıktıdaki database_id'yi wrangler.toml'a yaz
cp wrangler.toml.ornek wrangler.toml            # ve database_id satırını düzelt
npx wrangler@4 d1 execute zeytin-sira --remote --file schema.sql
openssl rand -base64 36 | npx wrangler@4 secret put GIZLI_TUZ
npx wrangler@4 deploy
node tohum.mjs --fabrika "[FABRİKA ADI]" --kisa ornekyaghane --ofis ofis1 --havuzcu havuz1 > /tmp/tohum.sql
npx wrangler@4 d1 execute zeytin-sira --remote --file /tmp/tohum.sql && rm /tmp/tohum.sql
```

## 9. Kapatma / geri alma

- Geçici kapatma: **Workers → zeytin-sira → Settings → Domains & Routes** → `sira.zeytindefteri.tr` → **Remove**.
  Çiftçi linkleri ve panel açılmaz; veri durur.
- Tamamen kaldırma: Worker'ı sil, sonra **D1 → zeytin-sira → Delete**. Bütün sıra verisi silinir.
- Web Tezgâh (`web.` / `relay.`) bu işlemlerden etkilenmez.

## Resmî kaynaklar

- [Workers Static Assets ve `run_worker_first`](https://developers.cloudflare.com/workers/static-assets/binding/)
- [Tek sayfa uygulama yönlendirmesi](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
- [Worker Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [Workers sınırları (ücretsiz plan)](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 sınırları](https://developers.cloudflare.com/d1/platform/limits/)
