// Çevrimdışı kuyruk: internet gidince havuzcunun işlemleri tarayıcıda sıraya girer, gelince sırayla gönderilir.
// Her işlemin tekil kimliği (op_id) vardır; sunucu aynı kimliği ikinci kez uygulamaz. Çakışmada sunucu kazanır,
// işlem kuyruktan "Çakışan kayıtlar" listesine geçer ve Türkçe söylenir.
// YD19 (T5): üç sonuç vardır — gönderildi; durdu (ağ, oturum, sunucu, nöbet, anahtar, eski sürüm: kayıt yerinde kalır);
// çakıştı (kalıcı çakışan listesine geçer, bağlı kayıtları da birlikte). Hiçbir kayıt sessizce düşmez.
import { bildirimMetniKodla, kesintiKoduMu } from "./hataKodlari.js";

/** Bu hatalar kaydın kendisinden değil cihazın durumundan gelir: kayıt yerinde kalır, kuyruk durur. */
export const DURDURAN_HATALAR = new Set([
  "NOBET_GEREKLI",
  "ANAHTAR_UYUSMAZ",
  "ANAHTAR_IZI_YOK",
  "ISTEMCI_ESKI",
  "DESTEK_YASAK",
  "OTURUM_YOK",
]);

/** Çakışan listesi en çok bu kadar kayıt tutar; dolarsa en eskisi değil, yeni çakışan da eklenir (silme yalnız elle). */
export const CAKISAN_UYARI_SINIRI = 50;
const ESLESME_EN_COK = 300;
const BILGI_EN_COK = 20;

/** "G-K7-3 → 14. sıra, 2 kişinin önüne yerleşti" (kişisel veri yok). */
export function yerlesmeBilgisi(gecici, siraNo, onuneGecti) {
  let m = String(gecici || "Çevrimdışı kayıt") + " → " + siraNo + ". sıra";
  if (Number(onuneGecti) > 0) {
    m += ", " + Number(onuneGecti) + " kişinin önüne yerleşti";
  }
  return m;
}

export function islemKimligi() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let s = "";
  for (const x of b) {
    s += String.fromCharCode(x);
  }
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export class Kuyruk {
  constructor(depo, anahtar = "zs_kuyruk") {
    this.depo = depo;
    this.anahtar = anahtar;
  }
  liste() {
    try {
      const l = JSON.parse(this.depo.getItem(this.anahtar) || "[]");
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  }
  _yaz(l) {
    this.depo.setItem(this.anahtar, JSON.stringify(l));
    // YD19: kuyruk değişince "N kayıt bekliyor" satırı ağı beklemeden güncellenir.
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("zs-kuyruk-degisti", { detail: { anahtar: this.anahtar } }));
    }
  }
  /**
   * islem: {yol, govde:{op_id,…}, ozet:"Başlat · 5"}. YD19: zaman (kayıt anı, cihaz saati) eklenir; isteğe bağlı
   * cevrimdisi: true (gönderirken "kaç ms önce yazıldı" eklenir), gecici ("G-K7-3"), iz (şifrelendiği anahtarın izi),
   * bagli (bağlı olduğu kaydın op_id'si; yol içinde "{op:<op_id>}" sunucu kimliğiyle değiştirilir).
   */
  ekle(islem) {
    const l = this.liste();
    if (!islem.govde.op_id) {
      islem.govde.op_id = islemKimligi();
    }
    if (!islem.zaman) {
      islem.zaman = Date.now();
    }
    l.push(islem);
    this._yaz(l);
    return islem.govde.op_id;
  }
  sayi() {
    return this.liste().length;
  }
  _okuDizi(ad) {
    try {
      const l = JSON.parse(this.depo.getItem(this.anahtar + ad) || "[]");
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  }
  _okuNesne(ad) {
    try {
      const o = JSON.parse(this.depo.getItem(this.anahtar + ad) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch {
      return {};
    }
  }
  /** Kalıcı "Çakışan kayıtlar" listesi: {islem, status, hata, mesaj, zaman, bagli_neden?}. */
  cakisanlar() {
    return this._okuDizi("_cakisan");
  }
  _cakisanYaz(l) {
    this.depo.setItem(this.anahtar + "_cakisan", JSON.stringify(l));
  }
  _cakisanEkle(islem, cevap, neden) {
    const l = this.cakisanlar();
    const body = (cevap && cevap.body) || {};
    l.push({
      islem,
      status: cevap ? cevap.status : 0,
      hata: body.hata || null,
      mesaj: neden || body.mesaj || "Sunucu kabul etmedi.",
      sira_no: body.sira_no ?? null,
      zaman: Date.now(),
    });
    this._cakisanYaz(l);
  }
  /** Çakışan kaydı elle siler (kâtip iki dokunuşla onaylar). Dönen: silindiyse true. */
  cakisanSil(opId) {
    const l = this.cakisanlar();
    const kalan = l.filter((c) => !(c.islem && c.islem.govde && c.islem.govde.op_id === opId));
    this._cakisanYaz(kalan);
    return kalan.length !== l.length;
  }
  /**
   * Çakışan kaydı kuyruğa geri koyar. Sunucu ilk sonucu 3 gün sakladığı için yeni dış op_id verilir; kayıt anı korunur.
   * onay: 48 saati geçen kayıt için kâtip onayı. Bağlı kayıtlar (yol "{op:eski}") yeni kimliğe bağlanır.
   * YD19 (Ç3): bugune: kapanmış güne düşen para kaydı bugünün kasasına yazılır (kâtip onayı). op_sabit kayıtta
   * (şifreli /cari, /kasa) op_id değişmez: şifreli veri op'a bağlıdır ve sunucu bu uçlarda reddi saklamaz.
   */
  cakisanYenidenGonder(opId, secenek = {}) {
    const l = this.cakisanlar();
    const i = l.findIndex((c) => c.islem && c.islem.govde && c.islem.govde.op_id === opId);
    if (i < 0) {
      return null;
    }
    const islem = { ...l[i].islem, govde: { ...l[i].islem.govde } };
    const yeniOp = islem.op_sabit ? opId : islemKimligi();
    islem.govde.op_id = yeniOp;
    if (secenek.onay) {
      islem.eski_onay = true;
    }
    if (secenek.bugune) {
      islem.bugune = true;
    }
    l.splice(i, 1);
    const bagliYeni = [];
    const kalan = [];
    for (const c of l) {
      if (c.islem && c.islem.bagli === opId) {
        const b = { ...c.islem, bagli: yeniOp, yol: String(c.islem.yol).replace("{op:" + opId + "}", "{op:" + yeniOp + "}") };
        bagliYeni.push(b);
      } else {
        kalan.push(c);
      }
    }
    this._cakisanYaz(kalan);
    const q = this.liste();
    q.push(islem, ...bagliYeni);
    this._yaz(q);
    return yeniOp;
  }
  /** Gönderilen kaydın sunucu kimliği (bağlı kayıtların yolu için). */
  eslesme(opId) {
    const m = this._okuNesne("_eslesme");
    return m[opId] ?? null;
  }
  _eslesmeYaz(opId, id) {
    const m = this._okuNesne("_eslesme");
    m[opId] = id;
    const anahtarlar = Object.keys(m);
    for (const a of anahtarlar.slice(0, Math.max(0, anahtarlar.length - ESLESME_EN_COK))) {
      delete m[a];
    }
    this.depo.setItem(this.anahtar + "_eslesme", JSON.stringify(m));
  }
  /** Son yerleşme bilgileri ("G-K7-3 → 14. sıra …"), en yenisi sonda. */
  bilgiler() {
    return this._okuDizi("_bilgi");
  }
  _bilgiEkle(metin) {
    const l = this.bilgiler();
    l.push({ metin, zaman: Date.now() });
    this.depo.setItem(this.anahtar + "_bilgi", JSON.stringify(l.slice(-BILGI_EN_COK)));
  }
  /** "{op:X}" yer tutucusunu sunucu kimliğiyle değiştirir; eşleşme yoksa null. */
  _yolCoz(yol) {
    const m = String(yol).match(/\{op:([A-Za-z0-9_-]+)\}/);
    if (!m) {
      return String(yol);
    }
    const id = this.eslesme(m[1]);
    if (id === null || id === undefined) {
      return null;
    }
    return String(yol).replace(m[0], String(id));
  }
  /** Bir kaydı ve ona bağlı bekleyenleri çakışan listesine taşır. Dönen: taşınan kayıt sayısı. */
  _cakisanaTasi(islem, cevap, neden) {
    this._cakisanEkle(islem, cevap, neden);
    const op = islem.govde && islem.govde.op_id;
    if (!op) {
      return 1;
    }
    let sayi = 1;
    const kalan = [];
    for (const b of this.liste()) {
      if (b.bagli === op) {
        this._cakisanEkle(b, null, "Bağlı olduğu kayıt gönderilemedi: " + (islem.ozet || "kayıt") + ".");
        sayi += 1;
      } else {
        kalan.push(b);
      }
    }
    this._yaz(kalan);
    return sayi;
  }
  /**
   * Sırayla gönderir. gonder(yol, govde) → {status, body}; ağ hatasında fırlatır.
   * Dönen: {gonderilen, mesajlar[], sonuclar[], durdu: "ag"|"oturum"|"sunucu"|null}
   */
  async gonderHepsi(gonder, secenek = {}) {
    const sonuc = { gonderilen: 0, mesajlar: [], sonuclar: [], durdu: null, cakisan: 0, bilgiler: [] };
    const simdi = typeof secenek.simdi === "function" ? secenek.simdi : () => Date.now();
    for (;;) {
      const l = this.liste();
      if (l.length === 0) {
        return sonuc;
      }
      const islem = l[0];
      // YD19 (T1): kayıt başka bir anahtarla şifrelendiyse gönderilmez (sunucu okunamaz veri kabul etmesin); durur.
      if (islem.iz && secenek.sunucuIzi && islem.iz !== secenek.sunucuIzi) {
        sonuc.durdu = "anahtar";
        return sonuc;
      }
      const yol = this._yolCoz(islem.yol);
      if (yol === null) {
        this._yaz(this.liste().slice(1));
        sonuc.cakisan += this._cakisanaTasi(islem, null, "Bağlı olduğu kayıt gönderilemedi.");
        continue;
      }
      let govde = islem.govde;
      if (islem.cevrimdisi && islem.zaman) {
        govde = { ...islem.govde, cevrimdisi: { gecen_ms: Math.max(0, Math.round(simdi() - Number(islem.zaman))) } };
        if (islem.eski_onay) {
          govde.cevrimdisi.onay = true;
        }
        if (islem.bugune) {
          govde.cevrimdisi.bugune = true;
        }
      }
      let cevap;
      try {
        cevap = await gonder(yol, govde);
      } catch {
        sonuc.durdu = "ag";
        return sonuc;
      }
      if (cevap.status === 401) {
        sonuc.durdu = "oturum";
        return sonuc;
      }
      if (cevap.status >= 500 || cevap.status === 429 || (cevap.body && kesintiKoduMu(cevap.body.kod))) {
        sonuc.durdu = "sunucu";
        if (cevap.body && kesintiKoduMu(cevap.body.kod) && cevap.body.mesaj) {
          sonuc.kesintiMesaj = cevap.body.mesaj;
        }
        return sonuc;
      }
      if (cevap.status >= 400 && cevap.body && DURDURAN_HATALAR.has(cevap.body.hata)) {
        // Cihaz durumundan gelen ret (nöbet, anahtar, eski sürüm, destek): kayıt yerinde kalır.
        sonuc.durdu = "kosul";
        sonuc.kosul = { hata: cevap.body.hata, mesaj: cevap.body.mesaj || "" };
        return sonuc;
      }
      // Başarılı ya da kalıcı ret: kuyruktan çıkar (aynı işlem sonsuza dek denenmez). Ret çakışan listesine geçer.
      this._yaz(this.liste().slice(1));
      sonuc.gonderilen += 1;
      sonuc.sonuclar.push({ islem, status: cevap.status, body: cevap.body });
      if (cevap.status >= 400) {
        const neden = cevap.body && cevap.body.mesaj ? cevap.body.mesaj : "sunucu kabul etmedi";
        sonuc.mesajlar.push(bildirimMetniKodla("Uygulanmadı: " + islem.ozet + ". " + neden, cevap.body, "uyari"));
        sonuc.cakisan += this._cakisanaTasi(islem, cevap);
        continue;
      }
      if (cevap.body && cevap.body.id !== undefined && islem.govde && islem.govde.op_id) {
        this._eslesmeYaz(islem.govde.op_id, cevap.body.id);
      }
      if (cevap.body && cevap.body.cevrimdisi && cevap.body.sira_no !== undefined) {
        const b = yerlesmeBilgisi(islem.gecici, cevap.body.sira_no, cevap.body.cevrimdisi.onune_gecti);
        this._bilgiEkle(b);
        sonuc.bilgiler.push(b);
        sonuc.mesajlar.push(b + ".");
      }
      if (cevap.body && cevap.body.kod_degisti) {
        sonuc.mesajlar.push(islem.ozet + ": kod değişti, yeni kod " + cevap.body.kod + ". Çiftçiye yeni kodu söyle.");
      }
    }
  }
}

/** Çevrimdışı için ayrılan yedek kodlar (kod + token + link). */
export class YedekKodlar {
  constructor(depo, anahtar = "zs_yedek") {
    this.depo = depo;
    this.anahtar = anahtar;
  }
  liste() {
    try {
      const l = JSON.parse(this.depo.getItem(this.anahtar) || "[]");
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  }
  ekle(yeni) {
    this.depo.setItem(this.anahtar, JSON.stringify(this.liste().concat(yeni)));
  }
  /** Bir yedek alır (kuyruğa girer, sunucuda bağlantı gelince kullanılır). Dünden eski yedekler atılır. */
  al(gun, oncekiGun) {
    const l = this.liste().filter((y) => y.gun === gun || y.gun === oncekiGun);
    const y = l.shift() || null;
    this.depo.setItem(this.anahtar, JSON.stringify(l));
    return y;
  }
  eksik(gun, hedef = 10) {
    const kalan = this.liste().filter((y) => y.gun === gun).length;
    return Math.max(0, hedef - kalan);
  }
  /** YD19 (E2): süresine 2 saatten fazla kalan (kullanılabilir) kodlar. Eski biçim (gecerli_son yok) güne göre. */
  kullanilabilir(simdi = Date.now(), gun = null, oncekiGun = null) {
    return this.liste().filter((y) => yedekKullanilabilirMi(y, simdi, gun, oncekiGun));
  }
  /** YD19 (E2): kullanılabilir bir kod alır; süresi dolanlar atılır (sunucuda da geçersizdir). */
  alZamanli(simdi = Date.now(), gun = null, oncekiGun = null) {
    const l = this.kullanilabilir(simdi, gun, oncekiGun);
    const y = l.shift() || null;
    this.depo.setItem(this.anahtar, JSON.stringify(l));
    return y;
  }
  /** YD19 (E2): kullanılabilir kod 5 ya da azsa 20'ye tamamlamak için gereken sayı; değilse 0. */
  eksikZamanli(simdi = Date.now(), gun = null, oncekiGun = null) {
    const k = this.kullanilabilir(simdi, gun, oncekiGun).length;
    return k <= YEDEK_ESIK ? Math.max(0, YEDEK_HEDEF - k) : 0;
  }
}

export const YEDEK_HEDEF = 20;
export const YEDEK_ESIK = 5;
export const YEDEK_PAYI_MS = 2 * 60 * 60 * 1000;

function yedekKullanilabilirMi(y, simdi, gun, oncekiGun) {
  if (!y || !y.kod || !y.token) {
    return false;
  }
  if (y.gecerli_son !== undefined && y.gecerli_son !== null) {
    return Number(y.gecerli_son) - YEDEK_PAYI_MS > Number(simdi);
  }
  if (!gun) {
    return true;
  }
  return y.gun === gun || y.gun === oncekiGun;
}

/**
 * Sunucudan son gelen listeye, henüz gönderilmemiş işlemleri uygular (ekranda hemen görünsün).
 * islem: {tur: "yeni"|"baslat"|"bitti"|"yag"|"iptal"|"tasi"|"geri"|"teslim", id, govde}. Sunucu cevabı gelince liste yenilenir.
 */
export function yerelGorunum(sira, islemler, simdi) {
  const l = sira.map((s) => ({ ...s }));
  for (const is of islemler) {
    if (is.tur === "yeni") {
      const enBuyuk = l.reduce((m, s) => Math.max(m, Number(s.konum) || 0), 0);
      l.push({
        id: "yerel-" + is.govde.op_id,
        gecici: true,
        sira_no: null,
        konum: enBuyuk + 1,
        kod: is.govde.yedek ? is.govde.yedek.kod : "····",
        token: is.govde.yedek ? is.govde.yedek.token : null,
        ad_sifreli: is.govde.ad_sifreli || null,
        ...(is.govde.bidonlar ? {
          bidonlar:is.govde.bidonlar.map(b=>({tur_id:b.tur_id,getirilen:b.adet})),
          bidon_adet:is.govde.bidon_adet,
          bidon_lt:is.govde.bidon_lt
        } : {}),
        kap: is.govde.kap || "kasa",
        kasa: is.govde.kasa,
        kg: is.govde.kg,
        durum: "sirada",
        gelis: is.zaman || simdi,
        // YD19 (Ç2): geçici numara ve kantar alanları (açık tartım listesinde dara alınabilsin).
        gecici_no: is.gecici || null,
        op_id: is.govde.op_id,
        brut_kg: is.govde.brut_kg ?? null,
        ara_kg: is.govde.ara_kg ?? null,
        dara_kg: is.govde.dara_kg ?? null,
        tahmini_dara: is.govde.tahmini_dara ?? null,
        plaka_sifreli: is.govde.plaka_sifreli || null,
        uretici_id: is.govde.uretici_id ?? null,
      });
      continue;
    }
    const s = l.find((x) => x.id === is.id);
    if (!s) {
      continue;
    }
    s.bekliyor = true;
    if (is.tur === "baslat" && s.durum === "sirada") {
      s.durum = "isleniyor";
      s.baslama = simdi;
    } else if (is.tur === "bitti" && s.durum === "isleniyor") {
      s.durum = "bitti";
      s.bitis = simdi;
      s.yag_kg = is.govde.yag_kg ?? null;
      if (is.govde.dolum && typeof is.govde.dolum === "object") {
        s.dolum = { ...is.govde.dolum };
      }
    } else if (is.tur === "yag" && s.durum === "bitti" && !s.teslim) {
      s.yag_kg = is.govde.yag_kg;
      if (is.govde.asit !== undefined) {
        s.asit = is.govde.asit;
      }
      if (is.govde.dolum && typeof is.govde.dolum === "object") {
        s.dolum = { ...(s.dolum || {}), ...is.govde.dolum };
      }
    } else if (is.tur === "teslim" && s.durum === "bitti" && s.yag_kg && !s.teslim) {
      s.teslim = simdi;
    } else if (is.tur === "geri" && is.govde.beklenen === "teslim") {
      // Teslim geri al: yalnız teslim işareti kalkar, yağ ve durum aynı kalır.
      s.teslim = null;
    } else if (is.tur === "iptal" && (s.durum === "sirada" || s.durum === "isleniyor")) {
      s.durum = "iptal";
      s.bitis = simdi;
    } else if (is.tur === "geri" && s.durum === is.govde.beklenen) {
      // Geri al: bitti → işleniyor (yağ silinir), iptal → başlamışsa işleniyor yoksa sırada, işleniyor → sırada.
      if (s.durum === "bitti") {
        s.durum = "isleniyor";
        s.bitis = null;
        s.yag_kg = null;
        s.dolum = null;
      } else if (s.durum === "iptal") {
        s.durum = s.baslama ? "isleniyor" : "sirada";
        s.bitis = null;
      } else if (s.durum === "isleniyor") {
        s.durum = "sirada";
        s.baslama = null;
      }
    } else if (is.tur === "tartim" && s.brut_kg !== null && s.brut_kg !== undefined && (s.dara_kg === null || s.dara_kg === undefined) && is.govde.dara_kg !== undefined) {
      // YD19 (Ç2): çevrimdışı dara: açık tartımdan çıkar, net yaklaşık gösterilir (kesin neti sunucu yazar).
      s.dara_kg = Number(is.govde.dara_kg);
      s.kg = Math.max(0, Number(s.brut_kg) - Number(s.ara_kg ?? 0) - s.dara_kg);
    } else if (is.tur === "tasi" && s.durum === "sirada") {
      const sirada = l.filter((x) => x.durum === "sirada").sort((a, b) => a.konum - b.konum);
      const i = sirada.indexOf(s);
      const j = is.govde.yon === "yukari" ? i - 1 : i + 1;
      if (j >= 0 && j < sirada.length) {
        const k = sirada[j].konum;
        sirada[j].konum = s.konum;
        s.konum = k;
      }
    }
  }
  const oncelik = { isleniyor: 0, sirada: 1, bitti: 2, iptal: 3 };
  l.sort((a, b) => oncelik[a.durum] - oncelik[b.durum] || (a.durum === "sirada" ? a.konum - b.konum : 0));
  return l;
}
