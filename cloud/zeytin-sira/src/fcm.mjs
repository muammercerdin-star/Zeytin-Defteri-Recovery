// Çiftçiye ANLIK bildirim: Firebase Cloud Messaging HTTP v1 (İP9-B / Yol B).
// Fabrikacı "Başlat/Bitti/İptal/Taşı" der demez sunucu çiftçinin telefonunu anında iter (uygulama kapalıyken de).
// Yalnız WebCrypto; dış bağımlılık yok. İtilen mesaj kişisel veri taşımaz (yalnız başlık + kısa metin + link).
// Servis hesabı anahtarı env.FCM_SERVIS_HESABI secret'ında durur; hiçbir dosyaya ya da koda yazılmaz.
import { b64u } from "./guvenlik.mjs";

const encoder = new TextEncoder();
const JWT_OMRU_SN = 3600;
const OAUTH_URL = "https://oauth2.googleapis.com/token";
const KAPSAM = "https://www.googleapis.com/auth/firebase.messaging";

// Erişim token'ı önbelleği (isolate ömrü boyunca): her gönderimde yeniden OAuth yapılmaz.
let tokenOnbellek = null;

/** Servis hesabı JSON'u ayrıştırılır. Yoksa ya da eksikse null → özellik uykuda (kayıt 503). */
export function servisHesabi(env) {
  const ham = env.FCM_SERVIS_HESABI;
  if (typeof ham !== "string" || ham.length < 2) {
    return null;
  }
  let h = null;
  try {
    h = JSON.parse(ham);
  } catch {
    return null;
  }
  if (!h || !h.client_email || !h.private_key || !h.project_id) {
    return null;
  }
  return h;
}

/** FCM yalnız geçerli servis hesabı tanımlıysa çalışır; yoksa özellik uykudadır. */
export function fcmAcikMi(env) {
  return servisHesabi(env) !== null;
}

/** PEM (PKCS#8) özel anahtarı WebCrypto RSASSA-PKCS1-v1_5 (SHA-256) imzalayıcıya çevirir. */
async function pemAnahtar(pem) {
  let temiz = pem.replace(/-----BEGIN PRIVATE KEY-----/, "");
  temiz = temiz.replace(/-----END PRIVATE KEY-----/, "");
  temiz = temiz.replace(/\s+/g, "");
  const ham = atob(temiz);
  const ikili = new Uint8Array(ham.length);
  for (let i = 0; i < ham.length; i++) {
    ikili[i] = ham.charCodeAt(i);
  }
  return crypto.subtle.importKey("pkcs8", ikili, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

/** Google OAuth2 için servis hesabı JWT'si (RS256). */
export async function servisJwt(hesap, simdi) {
  const baslik = { alg: "RS256", typ: "JWT" };
  const iat = Math.floor(simdi / 1000);
  const govde = {
    iss: hesap.client_email,
    scope: KAPSAM,
    aud: OAUTH_URL,
    iat: iat,
    exp: iat + JWT_OMRU_SN,
  };
  const taban = b64u(encoder.encode(JSON.stringify(baslik))) + "." + b64u(encoder.encode(JSON.stringify(govde)));
  const anahtar = await pemAnahtar(hesap.private_key);
  const imza = await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, anahtar, encoder.encode(taban));
  return taban + "." + b64u(new Uint8Array(imza));
}

/** Servis hesabı JWT'sini OAuth2 erişim token'ına çevirir (önbellekli). Başarısızlıkta null. */
async function erisimToken(env, simdi) {
  const hesap = servisHesabi(env);
  if (!hesap) {
    return null;
  }
  if (tokenOnbellek && tokenOnbellek.hesap === hesap.client_email && tokenOnbellek.biter > simdi + 60000) {
    return tokenOnbellek.token;
  }
  const jwt = await servisJwt(hesap, simdi);
  const govde = "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + encodeURIComponent(jwt);
  const yanit = await fetch(OAUTH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: govde,
  });
  if (!yanit.ok) {
    return null;
  }
  const j = await yanit.json();
  if (!j || !j.access_token) {
    return null;
  }
  const omur = (Number(j.expires_in) || 3600) * 1000;
  tokenOnbellek = { hesap: hesap.client_email, token: j.access_token, biter: simdi + omur };
  return j.access_token;
}

/**
 * Tek cihaza FCM v1 bildirimi. icerik = {baslik, metin, data}. Dönen {durum, sil}: sil=true ise kayıt ölmüş.
 *
 * HİBRİT (bildirim + veri): Uygulama kapalı/boştayken sistem, "notification" bloğunu uygulamayı uyandırmadan
 * KENDİSİ gösterir — MIUI/Doze gibi pil yönetimleri data-mesajını geciktirse de bildirim tipi anında düşer
 * (WhatsApp'ın yaptığı). Uygulama önplandayken "data" ile onMessageReceived çalışır, bildirimi uygulama kurar;
 * çift gösterim olmaz. Yüksek öncelik Doze'dan uyandırır; kısa TTL geç (bayat) teslimi engeller.
 *
 * YALNIZ VERİ (icerik.veriYalniz): "notification" bloğu yok; uygulama her durumda uyanır ve bildirimi KENDİSİ
 * kurar. "Yağın hazır" böyle gider: isim, kilo ve litre Google'dan geçmez, telefon kendi bağlantısıyla çeker.
 * Eski uygulama sürümleri data'daki kısa başlık/metni gösterir. Pil yönetimi geciktirirse uygulamanın takip
 * servisi yedektir.
 */
export async function fcmGonder(env, fcmToken, icerik, simdi) {
  const hesap = servisHesabi(env);
  if (!hesap) {
    return { durum: 0, sil: false };
  }
  const token = await erisimToken(env, simdi);
  if (!token) {
    return { durum: 0, sil: false };
  }
  const url = "https://fcm.googleapis.com/v1/projects/" + hesap.project_id + "/messages:send";
  const mesaj = {
    message: {
      token: fcmToken,
      notification: { title: icerik.baslik, body: icerik.metin },
      data: icerik.data,
      android: {
        priority: "high",
        ttl: "900s",
        notification: {
          channel_id: "zeytin_sira",
          notification_priority: "PRIORITY_HIGH",
          default_sound: true,
          click_action: "com.zeytindefteri.app.SIRA_OPEN",
        },
      },
    },
  };
  if (icerik.veriYalniz) {
    delete mesaj.message.notification;
    delete mesaj.message.android.notification;
    // Yağ bekleyebilir: telefon kapalı/uyuyorsa birkaç saat içinde yine teslim edilsin.
    mesaj.message.android.ttl = "10800s";
  }
  const yanit = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(mesaj),
  });
  if (yanit.status === 404) {
    return { durum: 404, sil: true };
  }
  if (yanit.status === 400) {
    // Geçersiz/ölü kayıt gövdede UNREGISTERED olarak gelebilir; yalnız o durumda silinir.
    let metin = "";
    try {
      metin = await yanit.text();
    } catch {
      metin = "";
    }
    return { durum: 400, sil: /UNREGISTERED/.test(metin) };
  }
  return { durum: yanit.status, sil: false };
}
