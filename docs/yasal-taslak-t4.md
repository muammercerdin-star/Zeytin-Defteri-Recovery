# KVKK / gizlilik metni eki — TASLAK (T4a: kasa, masraf, gün sonu)

> **Durum: TASLAKTIR, yayınlanmadı.** Kullanıcı (fabrika sahibi / Zeytin Defteri) onaylayınca sitedeki aydınlatma
> metnine ve veri işleme sözleşmesi taslağına (cloud/zeytin-sira/VERI_ISLEME_SOZLESMESI_TASLAK.md) eklenir. Saklama
> süreleri ve hukuki dayanaklar bir hukukçuya doğrulatılmalıdır. T3a taslağının (docs/yasal-taslak-t3.md) devamıdır;
> paragraflar sitedeki mevcut metnin diline uydurulmak üzere yazıldı.

## 1. Eklenecek paragraf: "Kasa defteri, masraf ve gün sonu (isteğe bağlı)"

Yağhane, sıra sistemindeki "Kasa ve cari" özelliğini açtıysa, fabrikanın günlük kasası da bu sistemde tutulabilir:

- kasaya giren paralar (üreticiden alınan tahsilat, diğer girişler);
- kasadan çıkan masraflar;
- her günün sonundaki sayım ve kapanış.

Özellik varsayılan olarak kapalıdır. Kasa ve cari açık değilse kasa defteri oluşmaz.

**İşlenen bilgiler.**

- Her kasa kaydının yönü (giriş / çıkış) ve tutarı.
- Ödeme şekli (nakit, kart, havale).
- Masraf kategorisi (mazot, elektrik, yevmiye gibi).
- Kısa açıklama ya da not.
- İptal edilen kayıtta iptal sebebi.
- Üreticiden alınan tahsilatlarda, kaydın hangi cari hareketinden geldiği (kimlik numarası).
- Gün sonu kapanışında:
  - bir önceki günden devreden nakit;
  - günün nakit girişleri ve çıkışları;
  - kasada olması gereken nakit;
  - sayılan nakit;
  - kart (POS) ve havale toplamı;
  - nakit farkı ve fark notu.

Masraf notuna kişi adı yazılabilir (ör. "yevmiye avansı · Mustafa"). Bu ad da şifreli tutulur. Yağhaneye, notlara
gereğinden fazla kişisel bilgi yazmaması önerilir. Telefon numarası bu özellikte istenmez ve tutulmaz.

**Şifreleme.** Tutarlar, kategoriler, notlar, iptal sebepleri ve kapanış rakamları yağhanenin bilgisayarında,
yağhanenin "fabrika anahtarı" ile şifrelenir (AES-GCM 256 bit). Sunucuya yalnız şifreli olarak gönderilirler.
Sunucu (Cloudflare) ve Zeytin Defteri bunları okuyamaz; toplam, devir ya da fark hesaplayamaz.

Sunucuda düz (şifresiz) duranlar yalnız şunlardır:

- kaydın kimlik numarası ve zamanı;
- kasa günü (tarih);
- kaydın kaynağı ("cari tahsilatı", "masraf" ya da "diğer giriş");
- iptal işareti;
- sürüm numarası;
- kaydı giren kullanıcının kimliği.

**Bilinçli açık nokta.** Tahsilattan gelen kasa kaydı, ait olduğu cari hareketine kimlik numarasıyla bağlıdır. Bu
yüzden sunucu, hangi cari kaydının nakit, kart ya da havale ile ödenmiş bir tahsilat olduğunu görebilir. Ancak
tutarını, ödeme şeklini ve üreticinin adını göremez. Bu bağ, tahsilat ile kasa kaydının birlikte ve eksiksiz
yazıldığını sunucunun denetleyebilmesi için gereklidir.

**Kim görebilir.** Kasa defterini yalnız fabrika anahtarı kendi cihazında bulunan yağhane çalışanları görebilir:

- ofis bilgisayarındaki ofis kullanıcısı;
- fabrika parolasını kendi telefonuna girmiş yağhane sahibi (patron).

Havuzcu hesabı kasa defterini göremez ve kasaya kayıt giremez.

**Patrona bildirim.** Bir masraf ya da giriş iptal edildiğinde yağhane sahibinin telefonuna içeriksiz bir bildirim
sinyali gider. Aynı kayıt iki bilgisayarda aynı anda değiştirildiğinde ve bir kapanış sonradan değiştirildiğinde de
aynı sinyal gider. Sinyalde tutar, kategori, not ve isim yoktur. Ayrıntı, sahibin telefonunda fabrika anahtarıyla
çözülür.

**Kayıtların değişmezliği.**

- Kasa kayıtları silinmez. Yanlış masraf ya da giriş, sebep yazılarak "iptal" olarak işaretlenir.
- İptal edilen kayıt hesaba katılmaz ama görünür kalır.
- Tahsilattan gelen kasa kaydı yalnız cari hesaptaki ters kayıtla düzeltilir; o zaman kasaya karşı kayıt yazılır.
- Gün sonu kapanışı gün başına bir kayıttır. Yeniden yapılırsa sürüm numarası artar ve patrona bildirilir.

**Amaç ve hukuki sebep (öneri).** Amaç, yağhanenin kendi kasa ve gider kaydını tutmasıdır: işletme defteri, nakit
kontrolü ve gün sonu mutabakatı. Önerilen dayanaklar:

- veri sorumlusunun hukuki yükümlülüğü (KVKK m. 5/2-ç);
- meşru menfaat (m. 5/2-f);
- tahsilat kayıtları için sözleşmenin ifası (m. 5/2-c).

Bu dayanaklar hukukçuya doğrulatılmalı.

**Veri sorumlusu.** Kayıtların veri sorumlusu yağhanedir. Zeytin Defteri yalnız şifreli kaydı saklayan veri
işleyendir.

## 2. Saklama süresi önerisi

| Veri | Öneri | Not |
|---|---|---|
| Kasa kayıtları (şifreli; iptaller dahil) | Kaydın yılını izleyen yıldan itibaren **10 yıl** | Ticari defter ve belgeler (TTK m. 82; VUK'ta 5 yıl). Hukukçu onayı gerekir. Kodda henüz otomatik silme YOK (T4a). Süre onaylanınca temizlik görevine eklenir. |
| Gün sonu kapanışları (şifreli) | Kasa kayıtlarıyla aynı süre | Devir zinciri kapanışlara dayanır; ara kapanış silinirse sonraki günlerin devri bozulur. |
| İptal ve değişiklik olayları (isimsiz, tutarsız) | 90 gün (mevcut olay kuralı) | Değişmedi (temizlik.mjs). |
| Masraf notundaki kişi adları | Notla aynı süre | Notlara gereksiz kişisel bilgi yazılmaması önerilir. |

## 3. İlgili kişinin hakları (ek cümle)

Bir masraf notunda adı geçen kişi (ör. yevmiyeli çalışan), kendisiyle ilgili kayıtlar için erişme, düzeltme ve
silme taleplerini yağhaneye iletir. Kayıtlar şifreli olduğu için Zeytin Defteri bu talepleri doğrudan yerine
getiremez. Yasal saklama süresi içinde kayıt silinmez. Gerekirse not düzeltilir; düzeltme kaydın sürümünü artırır.

## 4. Açık noktalar (onaydan önce)

1. Saklama süresi (10 yıl), otomatik silmenin ne zaman kodlanacağı ve patronun "kalıcı silme" yetkisi.
   Mimari belge §D bu yetkiyi patrona veriyor; T4a'da bu yetki yok, sonraki bir iş emrine bırakıldı.
2. Tahsilat–kasa bağının (cari_id) düz durması aydınlatma metninde ayrıca anılmalı mı? Önerimiz: evet, yukarıdaki
   "Bilinçli açık nokta" paragrafıyla.
3. Play Veri Güvenliği formu (T10): patron telefonunda kasa gösterilince (T4b) "finansal bilgi (diğer)" kaleminin,
   sunucuda şifreli olduğu notuyla nasıl beyan edileceği.
4. Fabrika parolası kaybında şifreli kasa ve kapanış kayıtları kalıcı olarak okunamaz. Bu, "basılı yedek" uyarısıyla
   birlikte metne yazılmalı (T3a önerisiyle aynı).
