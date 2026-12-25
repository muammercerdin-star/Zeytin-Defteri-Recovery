// YD44 (2): Tek seferlik (op_id) güvenli gönderim yardımcısı.
// Yalnız bellekte (RAM) çalışır; diske (localStorage/sessionStorage) yazmaz.
// - Ağ hatası, zaman aşımı veya 5xx: sonuç BELİRSİZDİR. Gönderilen gövde (op_id dahil) aynen saklanır;
//   form kilitlenir ve yeniden denemede aynı gövde aynı op_id ile yollanır.
// - Kesin cevap (2xx veya 4xx): bekleyen gövde silinir; 4xx sonrası düzeltilen form yeni op_id kullanır.
// - Gönderiliyor kilidi ilk await'ten önce kurulur, her çıkışta kaldırılır.
import { dugme, el } from "./ortak.js";

/** Bu süre içinde cevap gelmezse istek kesilir ve sonuç belirsiz sayılır (aynı op_id ile yeniden denenir). */
export const TEK_SEFER_ZAMAN_ASIMI_MS = 25000;

export const BELIRSIZ_MESAJ = "Kaydın yapılıp yapılmadığı belli değil. Yeniden dene.";
export const BELIRSIZ_VAZGEC_MESAJ = "Kaydın yapılıp yapılmadığı belli değil. Vazgeçersen listeden kontrol et.";

/** Cevap hiç gelmediyse, zaman aşımı ya da 5xx olduysa sonuç belirsizdir. 2xx ve 4xx kesindir. */
export function belirsizYanitMi(yanit) {
  if (!yanit) {
    return true;
  }
  const kod = Number(yanit.status);
  if (!Number.isFinite(kod) || kod === 0) {
    return true;
  }
  return kod >= 500;
}

function govdeKopyala(govde) {
  if (govde === undefined || govde === null) {
    return govde;
  }
  return JSON.parse(JSON.stringify(govde));
}

/**
 * Tek bir gönderim akışı için bellek içi tek-sefer durum makinesi oluşturur.
 */
export function tekSeferOlustur() {
  const st = {
    gonderiliyor: false,
    bekleyen: null,
    vazgecOnayAcik: false,
  };

  function gonderiliyorMu() {
    return Boolean(st.gonderiliyor);
  }

  function belirsizMi() {
    return Boolean(st.bekleyen);
  }

  function bekleyenAl() {
    return st.bekleyen;
  }

  function vazgecOnayAcikMi() {
    return Boolean(st.vazgecOnayAcik);
  }

  function vazgecOnayAc(acik) {
    if (st.gonderiliyor) {
      return;
    }
    st.vazgecOnayAcik = Boolean(acik);
  }

  function sifirla() {
    if (st.gonderiliyor) {
      return false;
    }
    st.bekleyen = null;
    st.vazgecOnayAcik = false;
    return true;
  }

  async function gonder({ hazirla, cagir, kilitDegisti } = {}) {
    if (st.gonderiliyor) {
      return { durum: "mesgul" };
    }
    st.gonderiliyor = true;
    if (typeof kilitDegisti === "function") {
      kilitDegisti(true);
    }
    try {
      let hedef = st.bekleyen;
      if (!hedef) {
        const hazir = typeof hazirla === "function" ? await hazirla() : null;
        if (!hazir || hazir.iptal || hazir.hata) {
          return { durum: "iptal", hazir: hazir || null };
        }
        hedef = {
          yol: String(hazir.yol || ""),
          yontem: String(hazir.yontem || "POST"),
          govde: govdeKopyala(hazir.govde),
          baglam: hazir.baglam === undefined ? null : hazir.baglam,
        };
      }
      const yanit = await cagir(hedef.yol, hedef.yontem, hedef.govde, { zamanAsimiMs: TEK_SEFER_ZAMAN_ASIMI_MS }).catch(() => null);
      if (belirsizYanitMi(yanit)) {
        st.bekleyen = hedef;
        st.vazgecOnayAcik = false;
        return {
          durum: "belirsiz",
          yanit,
          bekleyen: hedef,
          mesaj: BELIRSIZ_MESAJ,
        };
      }
      st.bekleyen = null;
      st.vazgecOnayAcik = false;
      return {
        durum: "kesin",
        yanit,
        govde: hedef.govde,
        baglam: hedef.baglam,
      };
    } finally {
      st.gonderiliyor = false;
      if (typeof kilitDegisti === "function") {
        kilitDegisti(false);
      }
    }
  }

  return {
    gonderiliyorMu,
    belirsizMi,
    bekleyenAl,
    vazgecOnayAcikMi,
    vazgecOnayAc,
    sifirla,
    gonder,
  };
}

/**
 * Belirsiz sonuç uyarısı ve Yeniden dene / onaylı Vazgeç kutusu (CSP uyumlu).
 * Belirsiz durum yoksa null döner.
 */
export function belirsizKutusuKur({
  takip,
  onYenidenDene,
  onVazgec,
  onDurumDegisti,
  ekSinif = "",
  anaDugmeSinif = "ana",
  ikincilDugmeSinif = "",
} = {}) {
  if (!takip || !takip.belirsizMi()) {
    return null;
  }
  const mesgul = takip.gonderiliyorMu();
  const kutu = el("div", "ts-belirsiz-kutu" + (ekSinif ? " " + ekSinif : ""));
  kutu.dataset.tsBelirsiz = "1";
  kutu.setAttribute("role", "alert");
  kutu.append(el("p", "ts-belirsiz-metin", BELIRSIZ_MESAJ));

  if (takip.vazgecOnayAcikMi()) {
    kutu.append(el("p", "ts-belirsiz-onay", BELIRSIZ_VAZGEC_MESAJ));
    const dugmeler = el("div", "ts-belirsiz-dugmeler");
    const evetBtn = dugme("Evet, vazgeç", ikincilDugmeSinif, () => {
      if (takip.gonderiliyorMu()) {
        return;
      }
      takip.sifirla();
      if (typeof onVazgec === "function") {
        return onVazgec();
      }
    });
    evetBtn.dataset.tsEylem = "vazgec-onay";
    evetBtn.disabled = mesgul;
    const kalBtn = dugme("Vazgeçme, kal", anaDugmeSinif, () => {
      if (takip.gonderiliyorMu()) {
        return;
      }
      takip.vazgecOnayAc(false);
      if (typeof onDurumDegisti === "function") {
        onDurumDegisti();
      }
    });
    kalBtn.dataset.tsEylem = "vazgec-iptal";
    kalBtn.disabled = mesgul;
    dugmeler.append(evetBtn, kalBtn);
    kutu.append(dugmeler);
    return kutu;
  }

  const dugmeler = el("div", "ts-belirsiz-dugmeler");
  const deneBtn = dugme("Yeniden dene", anaDugmeSinif, () => {
    if (takip.gonderiliyorMu()) {
      return;
    }
    if (typeof onYenidenDene === "function") {
      return onYenidenDene();
    }
  });
  deneBtn.dataset.tsEylem = "yeniden-dene";
  deneBtn.disabled = mesgul;
  const vazgecBtn = dugme("Vazgeç", ikincilDugmeSinif, () => {
    if (takip.gonderiliyorMu()) {
      return;
    }
    takip.vazgecOnayAc(true);
    if (typeof onDurumDegisti === "function") {
      onDurumDegisti();
    }
  });
  vazgecBtn.dataset.tsEylem = "vazgec";
  vazgecBtn.disabled = mesgul;
  dugmeler.append(deneBtn, vazgecBtn);
  kutu.append(dugmeler);
  return kutu;
}

/**
 * Verilen kapsayıcıdaki form alanlarını kilitler/açar; belirsiz uyarı kutusunun düğmelerine dokunmaz.
 */
export function formuKilitle(kap, kilitli) {
  if (!kap || typeof kap.querySelectorAll !== "function") {
    return;
  }
  const ogeler = kap.querySelectorAll("input, select, textarea, button");
  for (const oge of ogeler) {
    if (typeof oge.closest === "function" && oge.closest("[data-ts-belirsiz]")) {
      continue;
    }
    if (kilitli) {
      if (!oge.disabled) {
        oge.disabled = true;
        if (oge.dataset) {
          oge.dataset.tsKilit = "1";
        }
      }
    } else if (oge.dataset && oge.dataset.tsKilit === "1") {
      oge.disabled = false;
      delete oge.dataset.tsKilit;
    }
  }
}
