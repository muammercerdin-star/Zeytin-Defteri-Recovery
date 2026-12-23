// YD34 — Müşteri adı kutularının tek ortak sınırı: en çok 60 harf ve 80 bayt (adTemizle ile aynı). Sınırı aşan
// harf kutuya girmez ve kutunun altında not çıkar; böylece ad şifrelenirken sessizce kesilmez.
import { AD_EN_COK_BAYT } from "./anahtar.js";
import { el } from "./ortak.js";

export const AD_EN_COK_HARF = 60;
export const AD_SINIR_NOTU = "Ad en çok bu kadar uzun olabilir.";

const kodlayici = new TextEncoder();
const bolucu = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("tr", { granularity: "grapheme" })
  : null;

/** Metni görünen harflere böler; ayrı yazılmış işaretli harf ("g" + breve) tek harftir. */
function harfler(metin) {
  if (bolucu) {
    return Array.from(bolucu.segment(metin), (p) => p.segment);
  }
  return metin.match(/\P{M}\p{M}*|\p{M}+/gu) || [];
}

function bayt(metin) {
  return kodlayici.encode(metin).length;
}

export function adSigar(metin) {
  return bayt(metin) <= AD_EN_COK_BAYT && harfler(metin).length <= AD_EN_COK_HARF;
}

function adDolu(metin) {
  return bayt(metin) >= AD_EN_COK_BAYT || harfler(metin).length >= AD_EN_COK_HARF;
}

/**
 * Sığmayan metni imlecin hemen solundan (yani yeni yazılan ya da yapıştırılan yerin sonundan) harf harf kısaltır;
 * imlecin sağındaki eski yazı korunur. Dönen imleç yeni metindeki yeridir.
 */
export function adKirp(metin, imlec = metin.length) {
  const sol = harfler(metin.slice(0, imlec));
  const sag = harfler(metin.slice(imlec));
  while (sol.length && !adSigar(sol.join("") + sag.join(""))) {
    sol.pop();
  }
  while (sag.length && !adSigar(sol.join("") + sag.join(""))) {
    sag.pop();
  }
  const solMetin = sol.join("");
  return { metin: solMetin + sag.join(""), imlec: solMetin.length };
}

/** Müşteri adı kutusuna sınırı bağlar. Klavye harf birleştirirken (isComposing) metne dokunulmaz. */
export function adKutusuBagla(giris) {
  // Tarayıcının kendi sınırı fazlasını habersiz atar; sınırı burası uygular.
  if (typeof giris.removeAttribute === "function") {
    giris.removeAttribute("maxlength");
  }
  let not = null;
  let birlesiyor = false;
  const notCiz = (acik) => {
    if (acik && (!not || !not.isConnected)) {
      not = el("p", "not ad-sinir-not", AD_SINIR_NOTU);
      not.setAttribute("role", "status");
      giris.after(not);
    }
    if (not) {
      not.classList.toggle("gizli", !acik);
    }
  };
  const uygula = () => {
    if (adSigar(giris.value)) {
      notCiz(adDolu(giris.value));
      return;
    }
    const imlec = typeof giris.selectionStart === "number" ? giris.selectionStart : giris.value.length;
    const yeni = adKirp(giris.value, imlec);
    giris.value = yeni.metin;
    giris.setSelectionRange(yeni.imlec, yeni.imlec);
    // Kutuyu dinleyen öteki kod da kısaltılmış adı görsün.
    giris.dispatchEvent(new Event("input", { bubbles: true }));
    notCiz(true);
  };
  giris.addEventListener("compositionstart", () => {
    birlesiyor = true;
  });
  giris.addEventListener("compositionend", () => {
    birlesiyor = false;
    uygula();
  });
  // Birleştirmeyi bitirmeden kutudan çıkaran klavyeler için son denetim.
  giris.addEventListener("change", () => {
    birlesiyor = false;
    uygula();
  });
  giris.addEventListener("input", (olay) => {
    if (birlesiyor || olay.isComposing) {
      notCiz(adDolu(giris.value));
      return;
    }
    uygula();
  });
}
