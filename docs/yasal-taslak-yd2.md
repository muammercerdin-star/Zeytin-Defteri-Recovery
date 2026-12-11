# KVKK / gizlilik metni eki — TASLAK (YD2: üretici kartında telefon)

> **Durum: TASLAKTIR, yayınlanmadı.** Kullanıcı (fabrika sahibi / Zeytin Defteri) onaylayınca sitedeki aydınlatma
> metnine ve veri işleme sözleşmesi taslağına (cloud/zeytin-sira/VERI_ISLEME_SOZLESMESI_TASLAK.md) eklenir. Saklama
> süreleri, açık rıza metni ve hukuki dayanaklar bir hukukçuya doğrulatılmalıdır. T3a taslağındaki
> (docs/yasal-taslak-t3.md) "Telefon numarası bu özellikte istenmez ve tutulmaz." cümlesi bu ekle birlikte
> güncellenmelidir (aşağıda 6. madde).

## 1. Eklenecek paragraf: "Üretici telefonu (isteğe bağlı, açık onayla)"

Yağhane, sıra sistemindeki "Üretici telefonu" özelliğini açarsa, kayıtlı üreticinin (üretici kartı olan çiftçinin)
cep telefonu numarası, **yalnız çiftçi açıkça kabul ederse**, üretici kartında saklanabilir. Özellik varsayılan
olarak kapalıdır. Kartı olmayan günlük müşterinin numarası bu özellikte saklanmaz; bugünkü gibi yalnız yağhanenin
cihazında, o gün için tutulur.

**Amaç.** Yağhanenin üreticiye ulaşabilmesi: sıkım sonucu, teslim, cari hesap ya da randevu için arama veya kısa
mesaj. Numara pazarlama, reklam ya da üçüncü kişilerle paylaşım için kullanılmaz.

**İşlenen bilgiler.**

- Üreticinin cep telefonu numarası.
- Çiftçinin numaranın saklanmasını kabul ettiği an (onay zamanı).

## 2. Açık onay

- Numara, yağhane görevlisi ekrandaki "Çiftçi telefonunun kaydedilmesini kabul etti" kutusunu işaretlemeden
  kaydedilemez. Kutu işaretli değilse numara hiçbir yere (şifreli olarak bile) gönderilmez.
- Onay zamanı numarayla birlikte, aynı şifreli kayıtta tutulur.
- Çiftçi onayını istediği an geri alabilir; bu durumda numara silinir (4. madde).

## 3. Şifreli saklama ve maskeleme

- Numara ve onay zamanı, yağhanenin bilgisayarında yağhanenin "fabrika anahtarı" ile şifrelenir (AES-GCM 256 bit)
  ve sunucuya yalnız üretici kartının şifreli kaydının içinde gönderilir. Sunucu (Cloudflare) ve Zeytin Defteri
  numarayı okuyamaz; numaranın kayıtlı olup olmadığını da göremez. Fabrika anahtarı sunucuda tutulmaz.
- Numara sunucuda düz (şifresiz) bir alanda, kayıt defterlerinde (log), adreslerde ya da arama isteklerinde
  bulunmaz. Telefonla arama yalnız yağhanenin bilgisayarında, çözülmüş kayıtlar üzerinde yapılır.
- Ekranlarda numara maskeli gösterilir ("0532 *** ** 45"). Tam numara yalnız görevli "Ara" ya da "SMS" düğmesine
  bastığı an telefonun arama / mesaj uygulamasına verilir; mesajı ya da aramayı görevli kendisi başlatır.
- Patron telefonundaki uygulamada da numara maskelidir; "Ara" düğmesi numarayı yalnız çevirici ekranına koyar.

## 4. Silme hakkı ve saklama süresi

- Üretici kartındaki "Telefonu sil" düğmesi numarayı ve onay zamanını şifreli kayıttan çıkarır; kayıt yeniden
  şifrelenir ve sunucudaki eski şifreli kayıt yerinde güncellenir. Sunucu, üretici kaydının eski bir kopyasını
  başka bir tabloda, olay geçmişinde ya da kuyrukta tutmaz.
- Yağhane, Ayarlar'daki "Pasif üreticilerin telefonlarını temizle" ile son 90, 180 ya da 365 gündür işlemi olmayan
  üreticilerin numaralarını topluca silebilir. Önerilen düzen: sezon sonunda 180 gün.
- **Yedek notu:** Altyapı sağlayıcının (Cloudflare D1) otomatik zaman yolculuğu (Time Travel) yedekleri en çok
  **30 gün** saklanır. Silinen numaranın şifreli eski hâli bu süre boyunca yalnız bu yedeklerde, yine şifreli ve
  sunucunun okuyamayacağı biçimde kalabilir; 30 gün sonunda yedeklerden de kendiliğinden düşer.

## 5. Yurt dışı aktarım notu

Sıra sistemi Cloudflare altyapısını kullanır; sunucular yurt dışında olabilir. Numara bu altyapıya yalnız fabrika
anahtarıyla şifrelenmiş olarak yazılır; anahtar yurt dışına çıkmaz ve sunucu numarayı okuyamaz. Okunabilir
(şifresiz) telefon numarası yurt dışına aktarılmaz. (Şifreli verinin KVKK m. 9 kapsamındaki durumu hukukçuya
doğrulatılmalıdır.)

## 6. Güncellenecek mevcut cümleler (onaydan sonra)

- docs/yasal-taslak-t3.md: "Telefon numarası bu özellikte istenmez ve tutulmaz." → "Telefon numarası yalnız
  'Üretici telefonu' özelliği açıksa ve çiftçi açıkça kabul ederse, şifreli olarak tutulur (bkz. ilgili bölüm)."
- Sitedeki "Yağhane sırası" bölümünde "telefon numarası sunucuya gitmez" ifadesi, bu istisnayı anacak biçimde
  güncellenir.
