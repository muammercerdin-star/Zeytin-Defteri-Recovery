// T11 harici SMS sağlayıcı adaptörleri (Netgsm REST v2, Mutlucell XML, genel webhook ve opsiyonel köprü).
// Düz numara ve mesaj metni hiçbir yere loglanmaz; zaman aşımı ve 5xx belirsiz sayılır (yeniden denenmez).

const ZAMAN_ASIMI_MS = 10000;

export const SMS_SAGLAYICILAR = ["netgsm", "mutlucell", "webhook"];

function metinVar(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function gecerliHttpsUrl(v) {
  if (typeof v !== "string") {
    return null;
  }
  const temiz = v.trim();
  if (!temiz.startsWith("https://") || temiz.length < 10) {
    return null;
  }
  return temiz;
}

/** Env üzerinden şifreli köprü (SMS_KOPRU_URL) yapılandırılmış mı? */
export function kopruUrl(env) {
  return env ? gecerliHttpsUrl(env.SMS_KOPRU_URL) : null;
}

/** Harici şifreli köprü açık mı? */
export function kopruAcikMi(env) {
  return kopruUrl(env) !== null;
}

/** Seçilen sağlayıcının kimlik bilgileri env'de tam mı? */
export function saglayiciHazirMi(env, saglayici) {
  if (kopruAcikMi(env)) {
    return true;
  }
  if (!env || !saglayici) {
    return false;
  }
  if (saglayici === "netgsm") {
    return metinVar(env.NETGSM_USER) && metinVar(env.NETGSM_PASSWORD) && metinVar(env.NETGSM_HEADER);
  }
  if (saglayici === "mutlucell") {
    return metinVar(env.MUTLUCELL_USER) && metinVar(env.MUTLUCELL_PASSWORD) && metinVar(env.MUTLUCELL_ORG);
  }
  if (saglayici === "webhook") {
    return gecerliHttpsUrl(env.SMS_WEBHOOK_URL) !== null;
  }
  return false;
}

function b64Temel(kullanici, sifre) {
  const bytes = new TextEncoder().encode(kullanici + ":" + sifre);
  let ikili = "";
  for (const b of bytes) {
    ikili += String.fromCharCode(b);
  }
  return "Basic " + btoa(ikili);
}

function xmlKacis(deger) {
  return String(deger || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function guvenliFetch(url, secenek) {
  const kontrol = new AbortController();
  const zamanlayici = setTimeout(() => kontrol.abort(), ZAMAN_ASIMI_MS);
  try {
    return await fetch(url, { ...secenek, signal: kontrol.signal });
  } finally {
    clearTimeout(zamanlayici);
  }
}

function netgsmSinifla(httpDurum, govde) {
  if (httpDurum >= 500) {
    return { durum: "BELIRSIZ", hata_kod: "NETGSM_" + httpDurum };
  }
  let veri = null;
  try {
    veri = JSON.parse(govde);
  } catch {
    veri = null;
  }
  const kod = veri && veri.code !== undefined ? String(veri.code).trim() : String(govde || "").trim().split(/\s+/)[0];
  if (httpDurum >= 200 && httpDurum < 300 && kod === "00") {
    return { durum: "BASARI", hata_kod: null };
  }
  if (kod === "45" || kod === "46" || httpDurum === 402) {
    return { durum: "BAKIYE", hata_kod: "NETGSM_" + (kod || httpDurum) };
  }
  const ek = kod ? kod.slice(0, 24) : String(httpDurum);
  return { durum: "HATA", hata_kod: "NETGSM_" + ek };
}

function mutlucellSinifla(httpDurum, govde) {
  if (httpDurum >= 500) {
    return { durum: "BELIRSIZ", hata_kod: "MUTLUCELL_" + httpDurum };
  }
  const metin = String(govde || "").trim();
  if (httpDurum >= 200 && httpDurum < 300 && metin.startsWith("$")) {
    return { durum: "BASARI", hata_kod: null };
  }
  const kod = metin.split(/\s+/)[0].slice(0, 24);
  if (kod === "22") {
    return { durum: "BAKIYE", hata_kod: "MUTLUCELL_22" };
  }
  return { durum: "HATA", hata_kod: "MUTLUCELL_" + (kod || httpDurum) };
}

function webhookSinifla(httpDurum, govde) {
  if (httpDurum >= 500) {
    return { durum: "BELIRSIZ", hata_kod: "WEBHOOK_" + httpDurum };
  }
  if (httpDurum === 402) {
    return { durum: "BAKIYE", hata_kod: "WEBHOOK_402" };
  }
  if (httpDurum < 200 || httpDurum >= 300) {
    return { durum: "HATA", hata_kod: "WEBHOOK_" + httpDurum };
  }
  if (!govde) {
    return { durum: "BASARI", hata_kod: null };
  }
  try {
    const j = JSON.parse(govde);
    if (j && j.ok === false) {
      const kod = typeof j.hata_kod === "string" ? j.hata_kod.slice(0, 32) : "WEBHOOK_RET";
      return { durum: j.bakiye ? "BAKIYE" : "HATA", hata_kod: kod };
    }
  } catch {
    // 2xx düz metin yanıt da başarı sayılır.
  }
  return { durum: "BASARI", hata_kod: null };
}

async function netgsmGonder(env, tel, mesaj) {
  const url = gecerliHttpsUrl(env.NETGSM_URL) || "https://api.netgsm.com.tr/sms/rest/v2/send";
  const baslik = {
    Authorization: b64Temel(env.NETGSM_USER, env.NETGSM_PASSWORD),
    "Content-Type": "application/json",
  };
  const govde = JSON.stringify({
    msgheader: env.NETGSM_HEADER,
    messages: [{ msg: mesaj, no: tel.slice(2) }],
    encoding: "TR",
    iysfilter: "0",
    appname: "zeytindefteri",
  });
  const yanit = await guvenliFetch(url, { method: "POST", headers: baslik, body: govde });
  const metin = await yanit.text().catch(() => "");
  return netgsmSinifla(yanit.status, metin);
}

async function mutlucellGonder(env, tel, mesaj) {
  const url = gecerliHttpsUrl(env.MUTLUCELL_URL) || "https://smsgw.mutlucell.com/smsgw-ws/sndblkex";
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<smspack ka="' + xmlKacis(env.MUTLUCELL_USER) + '" pwd="' + xmlKacis(env.MUTLUCELL_PASSWORD) + '" org="' + xmlKacis(env.MUTLUCELL_ORG) + '">' +
    "<mesaj><metin>" + xmlKacis(mesaj) + "</metin><nums>" + xmlKacis(tel.slice(2)) + "</nums></mesaj>" +
    "</smspack>";
  const yanit = await guvenliFetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/xml; charset=utf-8" },
    body: xml,
  });
  const metin = await yanit.text().catch(() => "");
  return mutlucellSinifla(yanit.status, metin);
}

async function webhookGonder(env, tel, mesaj, opId, tur) {
  const url = gecerliHttpsUrl(env.SMS_WEBHOOK_URL);
  const baslik = { "Content-Type": "application/json", "Idempotency-Key": opId };
  if (metinVar(env.SMS_WEBHOOK_ANAHTAR)) {
    baslik.Authorization = "Bearer " + env.SMS_WEBHOOK_ANAHTAR.trim();
  }
  const yanit = await guvenliFetch(url, {
    method: "POST",
    headers: baslik,
    body: JSON.stringify({ op_id: opId, tel, mesaj, tur }),
  });
  const metin = await yanit.text().catch(() => "");
  return webhookSinifla(yanit.status, metin);
}

/** Opsiyonel şifreli köprü (SMS_KOPRU_URL): düz numara Worker'a gelmeden şifreli paketi iletir. */
export async function kopruGonder(env, yuk) {
  const url = kopruUrl(env);
  if (!url) {
    return { durum: "HATA", hata_kod: "KOPRU_YOK" };
  }
  const baslik = { "Content-Type": "application/json", "Idempotency-Key": yuk.op_id };
  if (metinVar(env.SMS_KOPRU_ANAHTAR)) {
    baslik.Authorization = "Bearer " + env.SMS_KOPRU_ANAHTAR.trim();
  }
  try {
    const yanit = await guvenliFetch(url, {
      method: "POST",
      headers: baslik,
      body: JSON.stringify({
        op_id: yuk.op_id,
        yaghane_id: yuk.yaghane_id,
        kisa_ad: yuk.kisa_ad,
        tablo: "sms_kuyruk",
        tur: yuk.tur,
        tel_sifreli: yuk.tel_sifreli,
        mesaj: yuk.mesaj,
        saglayici: yuk.saglayici || null,
      }),
    });
    const metin = await yanit.text().catch(() => "");
    return webhookSinifla(yanit.status, metin);
  } catch {
    return { durum: "BELIRSIZ", hata_kod: "KOPRU_AG" };
  }
}

/** Sağlayıcıya tek SMS gönderir; dönen { durum: "BASARI"|"HATA"|"BAKIYE"|"BELIRSIZ", hata_kod }. */
export async function saglayiciGonder(env, saglayici, tel, mesaj, opId, tur) {
  if (!saglayici || !SMS_SAGLAYICILAR.includes(saglayici)) {
    return { durum: "HATA", hata_kod: "SAGLAYICI_YOK" };
  }
  if (!saglayiciHazirMi(env, saglayici)) {
    return { durum: "HATA", hata_kod: "SAGLAYICI_AYARSIZ" };
  }
  try {
    if (saglayici === "netgsm") {
      return await netgsmGonder(env, tel, mesaj);
    }
    if (saglayici === "mutlucell") {
      return await mutlucellGonder(env, tel, mesaj);
    }
    return await webhookGonder(env, tel, mesaj, opId, tur);
  } catch {
    // Ağ kopması ya da zaman aşımı: mesaj gitmiş olabilir, çift SMS riskine karşı belirsiz kapatılır.
    return { durum: "BELIRSIZ", hata_kod: "AG_BELIRSIZ" };
  }
}
