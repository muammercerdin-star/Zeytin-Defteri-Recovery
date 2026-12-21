// YD19 (Ç2) — Ofis sayfasının (kâtip, büyük düğmeli ekran, kantar tableti) ortak çevrimdışı kuyruğu.
// - Saha modunun bugünkü anahtarlarını kullanır (zs_ofis_kuyruk, zs_ofis_yedek): eski kuyruk kaybolmaz.
// - Kuyruk kaydı sunucuya gidecek gövdenin aynısıdır: isim/plaka şifreli, telefon yok. Kayıt anı, geçici numara
//   ("G-K7-3") ve şifrelendiği anahtarın izi eklenir; hiçbiri kişisel veri değildir.
// - Tek gönderici: aynı anda iki gönderim olmaz (saha ekranı ve normal ofis aynı kilidi kullanır).
// - Yedek kod havuzu internet varken kendiliğinden tamamlanır: kullanılabilir kod 5 ya da azsa 20'ye.
import { Kuyruk, YedekKodlar, yerelGorunum } from "./kuyruk.js";

export const OFIS_KUYRUK_ANAHTARI = "zs_ofis_kuyruk";
export const OFIS_YEDEK_ANAHTARI = "zs_ofis_yedek";
export const GECICI_SAYAC_ANAHTARI = "zs_gecici_sayac";
const YEDEK_DENEME_ARALIGI_MS = 60 * 1000;
/** Yedek kod isteyebilen roller (sunucu: havuz/dolum/tv cihazı 403). */
const YEDEK_ALAN_CIHAZ_ROLLERI = new Set(["ofis", "kantar"]);

const ic = { gonderiliyor: false, yedekSon: 0, yedekSuruyor: false };

export function cihazKuyrugu(d) {
  return new Kuyruk(d, OFIS_KUYRUK_ANAHTARI);
}

export function yedekHavuzu(d) {
  return new YedekKodlar(d, OFIS_YEDEK_ANAHTARI);
}

/** Rol harfi: K kantar, O ofis (kişisel ya da ofis cihazı), H havuz. */
function rolHarfi(veri) {
  const rol = veri && veri.cihaz && veri.cihaz.rol ? veri.cihaz.rol : veri && veri.ben ? veri.ben.rol : "ofis";
  if (rol === "kantar") {
    return "K";
  }
  if (rol === "havuz" || rol === "havuzcu") {
    return "H";
  }
  return "O";
}

/**
 * Geçici numara: "G-" + rol harfi + cihaz no + "-" + sıra ("G-K7-3"). Kişisel oturumda cihaz no yoktur ("G-O-3").
 * Sayaç yaghane gününe bağlıdır; yeni günde 1'den başlar.
 */
export function geciciNumara(d, veri) {
  const gun = String((veri && veri.gun) || "");
  let sayac = { gun, n: 0 };
  try {
    const eski = JSON.parse(d.getItem(GECICI_SAYAC_ANAHTARI) || "null");
    if (eski && eski.gun === gun && Number.isInteger(eski.n)) {
      sayac = eski;
    }
  } catch {
    sayac = { gun, n: 0 };
  }
  sayac.n += 1;
  try {
    d.setItem(GECICI_SAYAC_ANAHTARI, JSON.stringify(sayac));
  } catch {
    // depo dolu: numara yine verilir
  }
  const no = veri && veri.cihaz && veri.cihaz.id ? String(veri.cihaz.id) : "";
  return "G-" + rolHarfi(veri) + no + "-" + sayac.n;
}

/** Önceki yaghane günü (YYYY-AA-GG). */
export function oncekiGunu(gun) {
  const t = Date.parse(String(gun) + "T12:00:00Z");
  if (!Number.isFinite(t)) {
    return null;
  }
  return new Date(t - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Kullanılabilir bir yedek kod alır (yoksa null: kayıt yine kuyruğa girer, kod/QR internet gelince verilir). */
export function yedekAl(d, veri, simdi = Date.now()) {
  const gun = veri && veri.gun ? veri.gun : null;
  return yedekHavuzu(d).alZamanli(simdi, gun, gun ? oncekiGunu(gun) : null);
}

/** Alınan ama kullanılmayan yedek kodu havuza geri koyar (form hatası). */
export function yedekGeriKoy(d, yedek) {
  if (yedek) {
    yedekHavuzu(d).ekle([yedek]);
  }
}

/**
 * Yedek havuzunu internet varken tamamlar: kullanılabilir kod 5 ya da azsa 20'ye. Destek oturumu, saklı (çevrimdışı)
 * veri ve yedek alamayan roller atlanır. En çok dakikada bir denenir. Dönen: alınan kod sayısı.
 */
export async function yedekHavuzuTamamla(d, api, veri, simdi = Date.now()) {
  if (!d || !veri || veri.destek === true || veri.cevrimdisi || ic.yedekSuruyor) {
    return 0;
  }
  if (veri.cihaz && veri.cihaz.rol && !YEDEK_ALAN_CIHAZ_ROLLERI.has(veri.cihaz.rol)) {
    return 0;
  }
  if (!veri.cihaz && veri.ben && veri.ben.rol !== "ofis") {
    return 0;
  }
  if (Number(simdi) - ic.yedekSon < YEDEK_DENEME_ARALIGI_MS) {
    return 0;
  }
  const havuz = yedekHavuzu(d);
  const gun = veri.gun || null;
  const eksik = havuz.eksikZamanli(simdi, gun, gun ? oncekiGunu(gun) : null);
  if (eksik <= 0) {
    return 0;
  }
  ic.yedekSon = Number(simdi);
  ic.yedekSuruyor = true;
  try {
    // Süresi dolanları at, kullanılabilirleri koru.
    const kalan = havuz.kullanilabilir(simdi, gun, gun ? oncekiGunu(gun) : null);
    const r = await api("/api/yaghane/yedek", "POST", { adet: eksik }).catch(() => null);
    if (r && r.status === 201 && r.body && Array.isArray(r.body.yedek)) {
      d.setItem(OFIS_YEDEK_ANAHTARI, JSON.stringify(kalan.concat(r.body.yedek)));
      return r.body.yedek.length;
    }
    return 0;
  } finally {
    ic.yedekSuruyor = false;
  }
}

/**
 * Yeni kayıt (yeni müşteri ya da kantar brütü) kuyruğa girer. Dönen: kuyruk kaydı.
 * govde: yeniMusteriGovdesi'nin gövdesi (op_id dahil); yedek varsa govde.yedek'e konmuş olmalı.
 */
export function yeniKayitKuyruga(d, veri, govde, ozet, ek = {}) {
  const k = cihazKuyrugu(d);
  const mevcut = k.liste().find((x) => x.govde && x.govde.op_id === govde.op_id);
  if (mevcut) {
    return mevcut;
  }
  const islem = {
    tur: "yeni",
    id: null,
    yol: "/api/yaghane/sira",
    govde,
    ozet,
    cevrimdisi: true,
    gecici: geciciNumara(d, veri),
    iz: veri && veri.ayar ? veri.ayar.anahtar_izi || null : null,
    zaman: Number(ek.zaman || Date.now()),
  };
  k.ekle(islem);
  return islem;
}

/**
 * Kuyruktaki bir kayda bağlı ya da var olan sıra satırına çevrimdışı işlem (ör. kantar darası) ekler.
 * hedef: sıra satırı (id sayı ya da "yerel-<op>"). Dönen: kuyruk kaydı.
 */
export function bagliIslemKuyruga(d, veri, hedef, ek, govde, ozet) {
  const k = cihazKuyrugu(d);
  const yerel = typeof hedef.id === "string" && hedef.id.startsWith("yerel-");
  const bagli = yerel ? hedef.op_id || hedef.id.slice("yerel-".length) : null;
  const islem = {
    tur: ek.tur,
    id: hedef.id,
    yol: "/api/yaghane/sira/" + (yerel ? "{op:" + bagli + "}" : hedef.id) + "/" + ek.uc,
    govde,
    ozet,
    iz: veri && veri.ayar ? veri.ayar.anahtar_izi || null : null,
  };
  if (bagli) {
    islem.bagli = bagli;
  }
  k.ekle(islem);
  return islem;
}

/**
 * Sunucu listesine (ya da saklı listeye) kuyruktaki yeni kayıtları geçici satır olarak ekler. Kuyrukta yeni kayıt
 * yoksa aynı nesne döner (internet varken akış değişmez).
 */
export function kuyrukOrtusu(govde, d, simdi = Date.now()) {
  if (!govde || !Array.isArray(govde.sira) || !d) {
    return govde;
  }
  const l = cihazKuyrugu(d).liste();
  if (!l.some((x) => x.tur === "yeni" || x.tur === "tartim" || x.tur === "teslim")) {
    return govde;
  }
  return { ...govde, sira: yerelGorunum(govde.sira, l, simdi) };
}

/** Bu cihazda gönderilmeyi bekleyen kayıt sayısı. */
export function bekleyenSayisi(d) {
  return d ? cihazKuyrugu(d).sayi() : 0;
}

/** Çakışan kayıt sayısı. */
export function cakisanSayisi(d) {
  return d ? cihazKuyrugu(d).cakisanlar().length : 0;
}

/**
 * Kuyruğu gönderir (tek gönderici). api(yol, "POST", govde) → {status, body}; ağ hatasında null ya da fırlatır.
 * sunucuIzi: son /gun'daki anahtar izi (farklı anahtarla şifrelenen kayıt gönderilmez). Dönen: gonderHepsi sonucu
 * ya da başka gönderim sürüyorsa / kuyruk boşsa null.
 */
export async function kuyrukGonder(d, api, secenek = {}) {
  if (!d || ic.gonderiliyor) {
    return null;
  }
  const k = cihazKuyrugu(d);
  if (k.sayi() === 0) {
    return null;
  }
  ic.gonderiliyor = true;
  try {
    return await k.gonderHepsi(
      async (yol, govde) => {
        const r = await api(yol, "POST", govde);
        if (!r) {
          throw new Error("ag");
        }
        return r;
      },
      { sunucuIzi: secenek.sunucuIzi || null }
    );
  } finally {
    ic.gonderiliyor = false;
  }
}

/** Gönderim sürüyor mu (saha rozeti için). */
export function kuyrukGonderiliyorMu() {
  return ic.gonderiliyor;
}

/** Testler için iç durumu sıfırlar. */
export function cevrimdisiKuyrukSifirla() {
  ic.gonderiliyor = false;
  ic.yedekSon = 0;
  ic.yedekSuruyor = false;
}
