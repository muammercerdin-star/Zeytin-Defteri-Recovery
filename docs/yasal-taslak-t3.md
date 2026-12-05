# KVKK / gizlilik metni eki — TASLAK (T3a: teslim ve tahsilat, üretici kartı, cari)

> **Durum: TASLAKTIR, yayınlanmadı.** Kullanıcı (fabrika sahibi / Zeytin Defteri) onaylayınca sitedeki aydınlatma
> metnine ve veri işleme sözleşmesi taslağına (cloud/zeytin-sira/VERI_ISLEME_SOZLESMESI_TASLAK.md) eklenir. Saklama
> süreleri ve hukuki dayanaklar bir hukukçuya doğrulatılmalıdır. Aşağıdaki paragraflar sitedeki mevcut metnin
> diline uydurulmak üzere yazıldı.

## 1. Eklenecek paragraf: "Kasa ve cari (isteğe bağlı)"

Yağhane, sıra sistemindeki "Kasa ve cari" özelliğini açarsa, yağ tesliminde sıkım ücretinin nasıl ödendiği ve
ödenmeyen kısmın üreticinin cari hesabına yazılması bu sistemde tutulur. Özellik varsayılan olarak kapalıdır;
yağhane açmadıkça hiçbir tahsilat ya da cari kaydı oluşmaz.

**İşlenen bilgiler.**

- Üreticinin adı soyadı.
- Köyü (isteğe bağlı).
- Yağhanenin üretici hakkında yazdığı kısa not (isteğe bağlı).
- Her işlemin türü: sıkım ücreti, teneke / bidon ücreti, tahsilat, ödeme ya da düzeltme.
- Her işlemin tutarı, borç ya da alacak yönü ve ödeme şekli (nakit, kart, havale / EFT).
- Her işlemin kısa açıklaması: sıra numarası, kilo, yağ litresi, teslim şekli (teneke, bidon, kendi kabı, emanet).
- Düzeltmelerde sebep.

Telefon numarası bu özellikte istenmez ve tutulmaz. Sunucuda düz (şifresiz) duranlar yalnız kişiyi tanıtmayan
işletme sayılarıdır: kilo, yağ litresi, kilo başına uygulanan sıkım ücreti, teneke / bidon birim fiyatı ve kayıtların
sıra numarası ile zamanı.

**Şifreleme.** Ad, köy, not ve bütün tutarlar yağhanenin bilgisayarında, yağhanenin "fabrika anahtarı" ile
şifrelenir (AES-GCM 256 bit) ve sunucuya yalnız şifreli olarak gönderilir. Sunucu (Cloudflare) ve Zeytin Defteri bu
bilgileri okuyamaz, bakiye hesaplayamaz. Fabrika anahtarı sunucuda tutulmaz; yalnız yağhanenin cihazlarında durur.

**Kim görebilir.** Bilgileri yalnız fabrika anahtarı kendi cihazında bulunan yağhane çalışanları görebilir:

- ofis bilgisayarındaki ofis kullanıcısı;
- fabrika parolasını kendi telefonuna girmiş yağhane sahibi (patron).

Havuzcu hesabı kasa ve cari kayıtlarını göremez.

**Patrona bildirim.** Bir kayıt düzeltildiğinde ya da tarifenin altında ücret uygulandığında yağhane sahibinin
telefonuna içeriksiz bir bildirim sinyali gider. Bu sinyalde isim ve tutar yoktur. Ayrıntı, sahibin telefonunda
fabrika anahtarıyla çözülür.

**Kayıtların değişmezliği.** Cari kayıtlar silinmez; yanlış kayıt, aynı tutarda ters kayıtla düzeltilir. Yalnız
yanlışlıkla yapılan bir teslim 30 dakika içinde geri alınabilir. Geri alınan teslimin kayıtları "geri alındı" olarak
işaretlenir ve hesaba katılmaz.

**Amaç ve hukuki sebep (öneri).** Yağhane ile üretici arasındaki hizmet ilişkisinin (sıkım, teslim, ücret) kaydı ve
alacak takibi. Önerilen dayanaklar:

- sözleşmenin kurulması ve ifası (KVKK m. 5/2-c);
- veri sorumlusunun hukuki yükümlülüğü (m. 5/2-ç);
- meşru menfaat (m. 5/2-f).

Bu dayanaklar hukukçuya doğrulatılmalı.

**Veri sorumlusu.** Kayıtların veri sorumlusu yağhanedir. Zeytin Defteri yalnız şifreli kaydı saklayan veri
işleyendir.

## 2. Saklama süresi önerisi

| Veri | Öneri | Not |
|---|---|---|
| Cari hareketler (şifreli) | Son hareketten itibaren **10 yıl** | Ticari defter ve belgelerin saklanması (TTK m. 82; VUK'ta 5 yıl). Hukukçu onayı gerekir. Kodda henüz otomatik silme YOK (T3a); süre onaylanınca temizlik görevine eklenir. |
| Üretici kartı (şifreli ad, köy, not) | Son cari hareketle aynı süre; bakiyesi sıfır olan üreticide yağhanenin talebiyle daha erken silinebilir | Üreticinin silme talebi, yasal saklama süresiyle tartılır. |
| Geri alınmış (silindi = 1) satırlar | Cari hareketle aynı süre | Denetim izi (yanlış teslimin geri alındığı görülsün). |
| Düzeltme ve tarife altı olayları (isimsiz) | 90 gün (mevcut olay kuralı) | Değişmedi (temizlik.mjs). |
| Sıra satırları | 90 gün (mevcut) | Cari kaydı sıraya düz kimlikle bağlıdır. Sıra silinince cari kalır. Bağlantı yalnız "Sıra 4" yazısı olarak şifreli açıklamada kalır. |

## 3. İlgili kişinin hakları (ek cümle)

Üretici, kendisi hakkındaki cari kayıtlara erişme, düzeltme ve silme taleplerini yağhaneye iletir. Kayıtlar şifreli
olduğu için Zeytin Defteri bu talepleri doğrudan yerine getiremez. Yağhane, üretici kartından ekstreyi yazdırıp
(58 mm ya da A4) üreticiye verebilir.

## 4. Açık noktalar (onaydan önce)

1. Saklama süresi (10 yıl) ve otomatik silmenin ne zaman kodlanacağı.
2. Play Veri Güvenliği formu: T3b'de Android patron kokpiti cariyi gösterince "finansal bilgi (satın alma geçmişi /
   diğer)" ve "ad" kalemlerinin, sunucu tarafında şifreli olduğu notuyla nasıl beyan edileceği (T10'da doğrulanacak).
3. Fabrika parolası kaybında şifreli cari kayıtları kalıcı olarak okunamaz hale gelir. Bu, aydınlatma metninde
   açıkça yazılmalı mı? Önerimiz: evet, "basılı yedek" uyarısıyla birlikte.
