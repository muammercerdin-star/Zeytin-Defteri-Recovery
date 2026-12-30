// YD71 — Açılış ekranı, tek ofis paneli, Malaksör tek satır ve eski/yeni geçiş testleri (zs-110).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

const kok = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const web = join(kok, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");

const { SURUM } = await import(join(js, "surum.js"));

let n = 0;
let bad = 0;
function check(ok, ad, detay = "") {
  n++;
  if (!ok) {
    bad++;
    console.error("FAIL " + ad + (detay ? ": " + detay : ""));
  }
}
function esit(a, b, ad) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, ad, ok ? "" : JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

class Depo {
  constructor(ilk = {}) {
    this.m = new Map(Object.entries(ilk));
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  get length() {
    return this.m.size;
  }
}

function bozukDepo() {
  return {
    getItem() {
      throw new Error("depo kapali");
    },
    setItem() {
      throw new Error("depo kapali");
    },
    removeItem() {
      throw new Error("depo kapali");
    },
  };
}

function sahteSinifListesi(ilk = []) {
  const s = new Set(ilk);
  return {
    add(...a) {
      for (const x of a) {
        s.add(x);
      }
    },
    remove(...a) {
      for (const x of a) {
        s.delete(x);
      }
    },
    contains(x) {
      return s.has(x);
    },
    has(x) {
      return s.has(x);
    },
    toArray() {
      return [...s];
    },
  };
}

function miniDomKur({ ekranVar = true, metinBaslangic = "" } = {}) {
  const idler = new Map();
  const ogeKur = (tag) => {
    const o = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      textContent: "",
      type: "",
      children: [],
      attrs: new Map(),
      listeners: new Map(),
      classList: sahteSinifListesi(),
      setAttribute(k, v) {
        this.attrs.set(k, String(v));
      },
      getAttribute(k) {
        return this.attrs.has(k) ? this.attrs.get(k) : null;
      },
      appendChild(c) {
        c.parentNode = this;
        this.children.push(c);
        if (c.id) {
          idler.set(c.id, c);
        }
        return c;
      },
      insertBefore(c, ref) {
        c.parentNode = this;
        const i = ref ? this.children.indexOf(ref) : -1;
        if (i >= 0) {
          this.children.splice(i, 0, c);
        } else {
          this.children.unshift(c);
        }
        if (c.id) {
          idler.set(c.id, c);
        }
        return c;
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.children = this.parentNode.children.filter((x) => x !== this);
          this.parentNode = null;
        }
        if (this.id && idler.get(this.id) === this) {
          idler.delete(this.id);
        }
      },
      addEventListener(ad, fn) {
        if (!this.listeners.has(ad)) {
          this.listeners.set(ad, []);
        }
        this.listeners.get(ad).push(fn);
      },
      click() {
        for (const fn of this.listeners.get("click") || []) {
          fn();
        }
      },
      get firstChild() {
        return this.children[0] || null;
      },
    };
    return o;
  };
  const body = ogeKur("body");
  if (ekranVar) {
    const ekran = ogeKur("div");
    ekran.id = "acilis-ekran";
    ekran.className = "acilis-ekran";
    const p = ogeKur("p");
    p.id = "acilis-metin";
    p.className = "acilis-metin";
    p.textContent = metinBaslangic;
    ekran.appendChild(p);
    body.appendChild(ekran);
    idler.set("acilis-ekran", ekran);
    idler.set("acilis-metin", p);
  }
  const kok = { classList: sahteSinifListesi() };
  const doc = {
    documentElement: kok,
    body,
    getElementById(id) {
      if (idler.has(id)) {
        return idler.get(id);
      }
      const tara = (dugum) => {
        if (dugum.id === id) {
          return dugum;
        }
        for (const c of dugum.children || []) {
          const b = tara(c);
          if (b) {
            return b;
          }
        }
        return null;
      };
      return tara(body);
    },
    createElement(tag) {
      return ogeKur(tag);
    },
    addEventListener() {},
  };
  return { doc, kok, body };
}

// ===================================================================== 1) Statik, CSP, sürüm ve metin kontrolleri
{
  const sw = readFileSync(join(yag, "sw.js"), "utf8");
  const havuzcuHtml = readFileSync(join(yag, "havuzcu.html"), "utf8");
  const ofisHtml = readFileSync(join(yag, "ofis.html"), "utf8");
  const cihazCss = readFileSync(join(yag, "cihaz.css"), "utf8");
  const panelCss = readFileSync(join(yag, "panel.css"), "utf8");
  const stilCss = readFileSync(join(web, "stil.css"), "utf8");
  const havuzcuAcilis = readFileSync(join(js, "havuzcuAcilis.js"), "utf8");
  const gorunum = readFileSync(join(js, "gorunum.js"), "utf8");
  const mimari = readFileSync(join(kok, "docs/yaghane-mimari.md"), "utf8");

  esit(SURUM, "zs-111", "surum.js = zs-111");
  check(sw.includes('const SURUM = "zs-111";'), "sw.js = zs-111");
  check(sw.includes('"/yaghane/js/havuzcuAcilis.js"'), "sw.js havuzcuAcilis.js içerir");
  check(mimari.includes("## YD71"), "yaghane-mimari.md YD71 güncellendi");

  check(havuzcuHtml.includes('<link rel="stylesheet" href="/yaghane/cihaz.css">'), "havuzcu.html cihaz.css baştan bağlı");
  check(havuzcuHtml.includes('<script src="/yaghane/js/havuzcuAcilis.js"></script>'), "havuzcu.html modül olmayan havuzcuAcilis.js head içinde");
  check(havuzcuHtml.indexOf("havuzcuAcilis.js") < havuzcuHtml.indexOf("havuzcu.js"), "havuzcuAcilis.js modülden önce");
  check(havuzcuHtml.includes('id="acilis-ekran"') && havuzcuHtml.includes('id="bekleyen">Yükleniyor…<'), "havuzcu.html açılış kabı ve ilk Yükleniyor…");
  check(!/<script[^>]*>[^<]+<\/script>|style="/i.test(havuzcuHtml), "havuzcu.html satır içi betik/stil yok (CSP)");

  check(ofisHtml.includes('<div id="acilis-ekran" class="acilis-ekran" role="status" aria-live="polite"><p id="acilis-metin" class="acilis-metin">Panel açılıyor…</p></div>'), "ofis.html Panel açılıyor… ekranı");
  check(!ofisHtml.includes("gorunum-dugme") && !ofisHtml.includes("Yeni panel görünümü") && !ofisHtml.includes("Yeni görünüm solda menülü"), "ofis.html Kullanım kartından eski görünüm düğmesi ve açıklaması kalktı");
  const beklenenKvkk = '<p class="not">Çiftçi kendi sırasını ve o günkü sıra listesini görür. Listede başka müşteriler yalnız maskeli adla (“Al* Özd**”) görünür; kilo, kasa ve kodları gösterilmez. Maske bu bilgisayarda şifrelenir, sunucu okuyamaz. Tahminler kapasiteye göre hesaplanır. Telefon numarası normalde yalnız bu cihazda kalır. Otomatik SMS açıksa numara, mesaj gönderilebilsin diye sunucuda şifreli bekletilir; gönderim anında numara ve mesaj metni SMS firmasına iletilir, numara gönderilince hemen (gönderilemezse en geç 24 saatte) silinir. Üretici kartına kaydedilen telefonlar fabrika anahtarıyla şifreli saklanır. Şifreli isimler teslimden 24 saat sonra (yağını almamış müşteride gelişten en çok 7 gün), maskeler 24 saat, sıra ve numarasız SMS durum satırları 90 gün sonra silinir.</p>';
  check(ofisHtml.includes(beklenenKvkk), "ofis.html kişisel veri ve saklama süresi paragrafının tek kelimesi değişmedi");
  check(!/<script[^>]*>[^<]+<\/script>|style="/i.test(ofisHtml), "ofis.html satır içi betik/stil yok (CSP)");

  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(havuzcuAcilis + gorunum), "açılış betikleri CSP uyumlu");
  check(!havuzcuAcilis.includes("removeItem"), "havuzcuAcilis.js hiçbir depolama anahtarını silmez");
  check(!gorunum.includes("YEDEK_MS") && !gorunum.includes("3000"), "gorunum.js 3 sn yedeği kaldırıldı");
  check(!gorunum.includes('removeItem("zs_cihaz_') && !gorunum.includes('removeItem("zs_anahtar_'), "gorunum.js cihaz ve anahtar kayıtlarına dokunmaz");

  check(cihazCss.includes("html.acilis-bekliyor body > :not(#acilis-ekran)") && cihazCss.includes("pointer-events: none !important;"), "cihaz.css açılışta diğer tüm öğeleri gizler ve dokunulmaz yapar");
  check(panelCss.includes("html.yeni-panel:not(.panel-hazir) body { visibility: hidden; }") && panelCss.includes("html.yeni-panel:not(.panel-hazir) #acilis-ekran") && panelCss.includes("visibility: visible;"), "panel.css body hidden iken açılış ekranını görünür kılar");
  check(stilCss.includes(".usta-kart.usta-yag > span") && stilCss.includes("white-space: nowrap;") && /@media \(max-width: 760px\)[\s\S]*\.usta-kart\.usta-yag > span \{[^}]*font-size: 14px;/.test(stilCss), "stil.css Malaksör Yağa gidiyor yazısı telefonda 14 px tek satır");
}

// ===================================================================== 2) havuzcuAcilis.js VM birim testleri
{
  const kaynak = readFileSync(join(js, "havuzcuAcilis.js"), "utf8");
  function kos(depo, secenek = {}) {
    const dom = miniDomKur(secenek);
    const zamanlayicilar = [];
    let reloadSayi = 0;
    const ctx = {
      window: {
        localStorage: depo,
        location: {
          reload() {
            reloadSayi++;
          },
        },
        setTimeout(fn, ms) {
          zamanlayicilar.push({ fn, ms });
          return zamanlayicilar.length;
        },
      },
      document: dom.doc,
    };
    vm.runInNewContext(kaynak, ctx);
    return { ...dom, zamanlayicilar, get reloadSayi() { return reloadSayi; } };
  }

  // Kilitli havuz (varsayılan)
  const h = kos(new Depo({ zs_cihaz_rol: "havuz", zs_cihaz_kurulu: "1", zs_anahtar_test: "SIR" }));
  check(h.kok.classList.contains("cihaz-oturumu") && h.kok.classList.contains("cihaz-rol-havuz") && h.kok.classList.contains("acilis-bekliyor"), "havuz erken sınıflar");
  esit(h.doc.getElementById("acilis-metin").textContent, "Havuz ekranı açılıyor…", "havuz açılış metni");
  esit(h.zamanlayicilar.map((z) => z.ms), [10000], "havuz 10 sn zaman aşımı kurulu");

  // Kilitli havuz + Malaksör seçili (telefon)
  const hm = kos(new Depo({ zs_cihaz_rol: "havuz", zd_istasyon: "malaksor" }));
  check(hm.kok.classList.contains("acilis-malaksor") && hm.kok.classList.contains("acilis-bekliyor"), "malaksör sınıfı");
  esit(hm.doc.getElementById("acilis-metin").textContent, "Malaksör açılıyor…", "malaksör açılış metni");

  // Kilitli havuz tablet (>= 760 px): malaksör kayıtlı olsa da Havuz ekranı açılıyor… ve istasyon-acik ile kapanır
  {
    const domT = miniDomKur();
    const tZaman = [];
    vm.runInNewContext(kaynak, {
      window: {
        innerWidth: 1280,
        localStorage: new Depo({ zs_cihaz_rol: "havuz", zd_istasyon: "malaksor" }),
        location: { reload() {} },
        setTimeout(fn, ms) {
          tZaman.push({ fn, ms });
          return tZaman.length;
        },
      },
      document: domT.doc,
    });
    check(domT.kok.classList.contains("acilis-bekliyor") && !domT.kok.classList.contains("acilis-malaksor"), "tablette acilis-bekliyor açılır, acilis-malaksor koyulmaz");
    esit(domT.doc.getElementById("acilis-metin").textContent, "Havuz ekranı açılıyor…", "tablette açılış metni Havuz ekranı açılıyor…");
    domT.body.classList.add("istasyon-acik");
    tZaman[0].fn();
    check(!domT.kok.classList.contains("acilis-bekliyor") && !domT.kok.classList.contains("acilis-hata"), "tablette açılış ekranı doğru kapanır");
  }

  // Kilitli dolum
  const dol = kos(new Depo({ zs_cihaz_rol: "dolum" }));
  check(dol.kok.classList.contains("cihaz-oturumu") && dol.kok.classList.contains("cihaz-rol-dolum") && dol.kok.classList.contains("acilis-bekliyor"), "dolum erken sınıflar");
  esit(dol.doc.getElementById("acilis-metin").textContent, "Yağcı ekranı açılıyor…", "dolum açılış metni");

  // 10 sn zaman aşımı + Yeniden dene (depolama silmez)
  const depoSakla = new Depo({ zs_cihaz_rol: "havuz", zs_cihaz_kurulu: "1", zs_anahtar_test: "SIR", zs_kuyruk: '[{"a":1}]' });
  const gec = kos(depoSakla);
  gec.zamanlayicilar[0].fn();
  check(gec.kok.classList.contains("acilis-hata"), "10 sn sonrası acilis-hata");
  esit(gec.doc.getElementById("acilis-metin").textContent, "Açılamadı. İnterneti kontrol edin.", "10 sn sonrası hata metni");
  const btn = gec.doc.getElementById("acilis-yenile");
  check(Boolean(btn) && btn.textContent === "Yeniden dene", "10 sn sonrası Yeniden dene düğmesi");
  btn.click();
  esit(gec.reloadSayi, 1, "Yeniden dene yalnız sayfayı yeniler");
  esit([depoSakla.getItem("zs_cihaz_rol"), depoSakla.getItem("zs_anahtar_test"), depoSakla.getItem("zs_kuyruk")], ["havuz", "SIR", '[{"a":1}]'], "Yeniden dene depolamayı silmez");

  // Normal havuzcu ve bozuk localStorage
  const norm = kos(new Depo({}));
  check(!norm.kok.classList.contains("acilis-bekliyor") && !norm.kok.classList.contains("cihaz-oturumu"), "normal havuzcuda açılış sınıfı yok");
  esit(norm.zamanlayicilar.length, 0, "normal havuzcuda zamanlayıcı yok");
  const bozuk = kos(bozukDepo());
  check(!bozuk.kok.classList.contains("acilis-bekliyor"), "bozuk localStorage havuzcuAcilis.js çökmez");

  // Eski HTML + yeni JS (HTML'de #acilis-ekran yok)
  const eskiHtml = kos(new Depo({ zs_cihaz_rol: "dolum" }), { ekranVar: false });
  check(Boolean(eskiHtml.doc.getElementById("acilis-ekran")), "eski havuzcu.html + yeni havuzcuAcilis.js ekranı oluşturur");
  esit(eskiHtml.doc.getElementById("acilis-metin").textContent, "Yağcı ekranı açılıyor…", "eski HTML'de de metin doğru");

  // Yeni HTML + eski JS: eski havuzcu.js body.istasyon-acik ekleyince 10 sn'de hata yerine kapanır
  const eskiJs = kos(new Depo({ zs_cihaz_rol: "havuz" }));
  eskiJs.body.classList.add("istasyon-acik");
  eskiJs.zamanlayicilar[0].fn();
  check(!eskiJs.kok.classList.contains("acilis-bekliyor") && !eskiJs.kok.classList.contains("acilis-hata"), "yeni HTML + eski havuzcu.js boş/hata ekranda kalmaz");
}

// ===================================================================== 3) gorunum.js VM birim testleri
{
  const kaynak = readFileSync(join(js, "gorunum.js"), "utf8");
  function kos(search, depo, secenek = {}) {
    const dom = miniDomKur({ ekranVar: secenek.ekranVar !== false, metinBaslangic: "Panel açılıyor…" });
    const zamanlayicilar = [];
    let reloadSayi = 0;
    const ctx = {
      URLSearchParams,
      window: {
        localStorage: depo,
        location: {
          search,
          reload() {
            reloadSayi++;
          },
        },
        setTimeout(fn, ms) {
          zamanlayicilar.push({ fn, ms });
          return zamanlayicilar.length;
        },
      },
      document: dom.doc,
    };
    vm.runInNewContext(kaynak, ctx);
    return { ...dom, zamanlayicilar, get reloadSayi() { return reloadSayi; } };
  }

  // Hiç kayıt yok
  const d0 = new Depo({});
  const r0 = kos("", d0);
  check(r0.kok.classList.contains("yeni-panel") && r0.kok.classList.contains("saha-modu") && !r0.kok.classList.contains("panel-hazir"), "ofis hiç kayıt yok: yeni-panel + saha-modu, panel-hazir yok");
  esit(r0.zamanlayicilar.map((z) => z.ms), [10000], "gorunum.js yalnız 10 sn zamanlayıcı kurar (3 sn yedeği yok)");

  // zd_gorunum=eski, zs_gorunum=eski, ?gorunum=eski, ?gorunum=yeni
  for (const [ad, arama, ilk] of [
    ["zd_gorunum=eski", "", { zd_gorunum: "eski", zs_cihaz_kisa_ad: "ortahan" }],
    ["zs_gorunum=eski", "", { zs_gorunum: "eski" }],
    ["?gorunum=eski", "?gorunum=eski", { zd_gorunum: "eski", zs_gorunum: "eski" }],
    ["?gorunum=yeni", "?gorunum=yeni", { zd_gorunum: "yeni" }],
  ]) {
    const dp = new Depo(ilk);
    const rr = kos(arama, dp);
    check(rr.kok.classList.contains("yeni-panel"), ad + " → yeni-panel");
    esit([dp.getItem("zd_gorunum"), dp.getItem("zs_gorunum")], [null, null], ad + " → eski görünüm kayıtları silindi");
    if (ilk.zs_cihaz_kisa_ad) {
      esit(dp.getItem("zs_cihaz_kisa_ad"), "ortahan", ad + " → zs_cihaz_* korunur");
    }
  }

  // Kantar kilidi ve saha modu korunur
  const dKantar = new Depo({ zs_cihaz_rol: "kantar", zd_gorunum: "eski" });
  const rKantar = kos("?gorunum=eski&saha=1", dKantar);
  check(rKantar.kok.classList.contains("yeni-panel") && rKantar.kok.classList.contains("cihaz-oturumu") && rKantar.kok.classList.contains("cihaz-rol-kantar") && !rKantar.kok.classList.contains("saha-modu"), "kantar kilidi korunur, saha açılmaz");
  esit(dKantar.getItem("zs_cihaz_rol"), "kantar", "kantar zs_cihaz_rol korunur");

  const dSaha = new Depo({ zd_saha_modu: "0" });
  const rSaha0 = kos("", dSaha);
  check(rSaha0.kok.classList.contains("yeni-panel") && !rSaha0.kok.classList.contains("saha-modu"), "zd_saha_modu=0 saha kapalı");
  const rSaha1 = kos("?saha=1", dSaha);
  check(rSaha1.kok.classList.contains("saha-modu") && dSaha.getItem("zd_saha_modu") === "1", "?saha=1 saha açar");

  // Bozuk/kapalı localStorage
  const rBozuk = kos("?gorunum=eski", bozukDepo());
  check(rBozuk.kok.classList.contains("yeni-panel") && rBozuk.kok.classList.contains("saha-modu"), "bozuk localStorage gorunum.js çökmez");

  // 10 sn zaman aşımı + Yeniden dene + geç gelen panel-hazir
  const dHata = new Depo({ zs_anahtar_ornek: "SIR" });
  const rHata = kos("", dHata);
  rHata.zamanlayicilar[0].fn();
  check(rHata.kok.classList.contains("acilis-hata") && !rHata.kok.classList.contains("panel-hazir"), "10 sn sonrası eski düzen gösterilmez, hata açılır");
  esit(rHata.doc.getElementById("acilis-metin").textContent, "Açılamadı. İnterneti kontrol edin.", "ofis 10 sn hata metni");
  const yBtn = rHata.doc.getElementById("acilis-yenile");
  check(Boolean(yBtn) && yBtn.textContent === "Yeniden dene", "ofis Yeniden dene düğmesi");
  yBtn.click();
  esit(rHata.reloadSayi, 1, "ofis Yeniden dene yalnız reload yapar");
  esit(dHata.getItem("zs_anahtar_ornek"), "SIR", "ofis Yeniden dene depolamayı silmez");

  // Panel zaten hazırsa 10 sn zamanlayıcısı hata göstermez
  const rHazir = kos("", new Depo({}));
  rHazir.kok.classList.add("panel-hazir");
  rHazir.zamanlayicilar[0].fn();
  check(!rHazir.kok.classList.contains("acilis-hata") && !rHazir.doc.getElementById("acilis-yenile"), "panel-hazir sonrası 10 sn hata çıkmaz");

  // Eski ofis.html (#acilis-ekran yok) + yeni gorunum.js
  const rEskiHtml = kos("", new Depo({}), { ekranVar: false });
  check(Boolean(rEskiHtml.doc.getElementById("acilis-ekran")), "eski ofis.html + yeni gorunum.js açılış ekranını kurar");
  esit(rEskiHtml.doc.getElementById("acilis-metin").textContent, "Panel açılıyor…", "eski ofis.html açılış metni");
}

// ===================================================================== 4) Gerçek havuzcu.js ve ofis.js uçtan uca DOM senaryoları
const altBetik = `
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const cfg = JSON.parse(process.env.TEST_CFG);

function seciciEslesir(el, tek) {
  if (!el || el.nodeType !== 1) return false;
  let parca = tek.trim();
  if (!parca) return false;
  const notlar = [];
  parca = parca.replace(/:not\\(([^)]+)\\)/g, (_, ic) => { notlar.push(ic.trim()); return ""; });
  const attrs = [];
  parca = parca.replace(/\\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\\]/g, (_, k, v) => { attrs.push([k, v]); return ""; });
  const tagM = parca.match(/^[a-zA-Z0-9-]+/);
  if (tagM && el.tagName.toLowerCase() !== tagM[0].toLowerCase()) return false;
  const idM = parca.match(/#([a-zA-Z0-9_-]+)/);
  if (idM && el.id !== idM[1]) return false;
  for (const cm of parca.matchAll(/\\.([a-zA-Z0-9_-]+)/g)) {
    if (!el.classList.contains(cm[1])) return false;
  }
  for (const [k, v] of attrs) {
    if (!el.hasAttribute(k)) return false;
    if (v !== undefined && el.getAttribute(k) !== v) return false;
  }
  for (const n of notlar) {
    if (seciciEslesir(el, n)) return false;
  }
  return true;
}
function zincirEslesir(el, secici) {
  const kisimlar = secici.trim().split(/\\s*(>)\\s*|\\s+/).filter(Boolean);
  let cur = el;
  let i = kisimlar.length - 1;
  if (!seciciEslesir(cur, kisimlar[i])) return false;
  i--;
  while (i >= 0) {
    if (kisimlar[i] === ">") {
      cur = cur.parentNode;
      i--;
      if (!cur || !seciciEslesir(cur, kisimlar[i])) return false;
      i--;
    } else {
      let ok = false;
      cur = cur.parentNode;
      while (cur && cur.nodeType === 1) {
        if (seciciEslesir(cur, kisimlar[i])) { ok = true; break; }
        cur = cur.parentNode;
      }
      if (!ok) return false;
      i--;
    }
  }
  return true;
}
function qsAll(kok, secici) {
  const parcalar = secici.split(",").map((s) => s.trim()).filter(Boolean);
  const sonuc = [];
  const tara = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 1) {
        if (parcalar.some((p) => zincirEslesir(c, p))) sonuc.push(c);
        tara(c);
      }
    }
  };
  tara(kok);
  return sonuc;
}

function dugumKur(tag, nodeType = 1) {
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    nodeType,
    tagName: nodeType === 1 ? tag.toUpperCase() : tag,
    parentNode: null,
    childNodes: [],
    dataset: {},
    value: "",
    defaultValue: "",
    checked: false,
    disabled: false,
    hidden: false,
    open: false,
    tabIndex: 0,
    type: "",
    name: "",
    href: "",
    _text: "",
    get id() { return attrs.get("id") || ""; },
    set id(v) { attrs.set("id", String(v)); },
    get className() { return attrs.get("class") || ""; },
    set className(v) { attrs.set("class", String(v || "")); },
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; },
    get isConnected() { let cur = this; while (cur) { if (cur === document) return true; cur = cur.parentNode; } return false; },
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); },
    get firstChild() { return this.childNodes[0] || null; },
    get firstElementChild() { return this.children[0] || null; },
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; },
    get previousElementSibling() { if (!this.parentNode) return null; const s = this.parentNode.children; const i = s.indexOf(this); return i > 0 ? s[i - 1] : null; },
    get nextSibling() { if (!this.parentNode) return null; const s = this.parentNode.childNodes; const i = s.indexOf(this); return i >= 0 ? s[i + 1] || null : null; },
    get textContent() { if (this.nodeType === 3) return this._text; return this.childNodes.map((c) => c.textContent).join(""); },
    set textContent(v) {
      if (this.nodeType === 3) { this._text = String(v ?? ""); return; }
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      if (v !== "" && v !== null && v !== undefined) {
        const t = dugumKur("#text", 3);
        t._text = String(v);
        t.parentNode = this;
        this.childNodes.push(t);
      }
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === "value") this.value = String(v);
      if (k === "type") this.type = String(v);
      if (k === "name") this.name = String(v);
      if (k === "href") this.href = String(v);
      if (k.startsWith("data-")) {
        const prop = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[prop] = String(v);
      }
    },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(c) {
      if (typeof c === "string") { const t = dugumKur("#text", 3); t._text = c; c = t; }
      if (c.nodeType === 11) { for (const x of [...c.childNodes]) this.appendChild(x); return c; }
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      this.childNodes.push(c);
      return c;
    },
    removeChild(c) {
      const i = this.childNodes.indexOf(c);
      if (i >= 0) { this.childNodes.splice(i, 1); c.parentNode = null; }
      return c;
    },
    insertBefore(c, ref) {
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      const i = ref ? this.childNodes.indexOf(ref) : -1;
      if (i >= 0) this.childNodes.splice(i, 0, c); else this.childNodes.push(c);
      return c;
    },
    append(...list) { for (const x of list) if (x !== null && x !== undefined) this.appendChild(x); },
    prepend(...list) { for (const x of [...list].reverse()) { if (x === null || x === undefined) continue; const n = typeof x === "string" ? Object.assign(dugumKur("#text", 3), { _text: x }) : x; this.insertBefore(n, this.childNodes[0] || null); } },
    before(...list) { if (!this.parentNode) return; for (const x of list) this.parentNode.insertBefore(x, this); },
    after(...list) { if (!this.parentNode) return; const ref = this.nextSibling; for (const x of list) this.parentNode.insertBefore(x, ref); },
    replaceWith(y) { if (!this.parentNode) return; this.parentNode.insertBefore(y, this); this.remove(); },
    replaceChildren(...list) { this.textContent = ""; this.append(...list); },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    contains(o) { let cur = o; while (cur) { if (cur === this) return true; cur = cur.parentNode; } return false; },
    closest(s) { let cur = this; while (cur && cur.nodeType === 1) { if (s.split(",").some((p) => zincirEslesir(cur, p))) return cur; cur = cur.parentNode; } return null; },
    querySelector(s) { return qsAll(this, s)[0] || null; },
    querySelectorAll(s) { return qsAll(this, s); },
    addEventListener(ad, fn) { if (!listeners.has(ad)) listeners.set(ad, []); listeners.get(ad).push(fn); },
    removeEventListener(ad, fn) { if (!listeners.has(ad)) return; listeners.set(ad, listeners.get(ad).filter((x) => x !== fn)); },
    dispatchEvent(ev) { const o = { target: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...ev }; for (const fn of [...(listeners.get(ev.type) || [])]) fn(o); },
    click() { this.dispatchEvent({ type: "click" }); },
    focus() { document.activeElement = this; },
    select() {},
    reset() {},
    scrollIntoView() {},
    getContext() { return { fillRect() {}, clearRect() {}, fillStyle: "" }; },
  };
  el.classList = {
    _set() { return new Set(el.className.split(/\\s+/).filter(Boolean)); },
    add(...a) { const s = this._set(); for (const x of a) if (x) s.add(x); el.className = [...s].join(" "); },
    remove(...a) { const s = this._set(); for (const x of a) s.delete(x); el.className = [...s].join(" "); },
    contains(x) { return this._set().has(x); },
    toggle(x, z) { const s = this._set(); const varMi = s.has(x); const yeni = z === undefined ? !varMi : Boolean(z); if (yeni) s.add(x); else s.delete(x); el.className = [...s].join(" "); return yeni; },
  };
  return el;
}

const document = dugumKur("#document", 9);
const htmlEl = dugumKur("html");
const headEl = dugumKur("head");
const bodyEl = dugumKur("body");
document.documentElement = htmlEl;
document.head = headEl;
document.body = bodyEl;
document.appendChild(htmlEl);
htmlEl.appendChild(headEl);
htmlEl.appendChild(bodyEl);
document.visibilityState = "visible";
document.hidden = false;
document.activeElement = null;
document.createElement = (t) => dugumKur(t, 1);
document.createElementNS = (_ns, t) => dugumKur(t, 1);
document.createDocumentFragment = () => dugumKur("#document-fragment", 11);
document.createTextNode = (t) => { const x = dugumKur("#text", 3); x._text = String(t || ""); return x; };
document.getElementById = (id) => document.querySelector("#" + id);
document.title = "";

const htmlMetin = readFileSync(cfg.htmlYol, "utf8");
const bodyIcerik = (htmlMetin.match(/<body>([\\s\\S]*?)<\\/body>/) || ["", ""])[1];
const voidler = new Set(["input", "meta", "link", "br", "hr", "img", "col", "area", "base", "source"]);
const yigin = [bodyEl];
const tokRe = /<(\\/)?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
let m;
while ((m = tokRe.exec(bodyIcerik))) {
  if (m[4] !== undefined) {
    if (m[4].trim()) {
      const t = dugumKur("#text", 3);
      t._text = m[4];
      yigin[yigin.length - 1].appendChild(t);
    }
    continue;
  }
  const kapama = Boolean(m[1]);
  const tag = m[2].toLowerCase();
  const attrStr = m[3] || "";
  if (kapama) {
    while (yigin.length > 1 && yigin[yigin.length - 1].tagName.toLowerCase() !== tag) yigin.pop();
    if (yigin.length > 1) yigin.pop();
    continue;
  }
  const dugum = dugumKur(tag);
  for (const am of attrStr.matchAll(/([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g)) {
    dugum.setAttribute(am[1], am[2] === undefined ? "" : am[2]);
  }
  yigin[yigin.length - 1].appendChild(dugum);
  if (!voidler.has(tag) && !attrStr.trim().endsWith("/")) yigin.push(dugum);
}

const lsMap = new Map(Object.entries(cfg.localStorage || {}));
const ssMap = new Map(Object.entries(cfg.sessionStorage || {}));
const depoKur = (harita) => ({
  getItem: (k) => (harita.has(k) ? harita.get(k) : null),
  setItem: (k, v) => harita.set(k, String(v)),
  removeItem: (k) => harita.delete(k),
  clear: () => harita.clear(),
  key: (i) => [...harita.keys()][i] ?? null,
  get length() { return harita.size; },
});
const localStorage = depoKur(lsMap);
const sessionStorage = depoKur(ssMap);

const hatalar = [];
const yonlendirmeler = [];
let reloadSayi = 0;
const loc = {
  origin: "https://sira.zeytindefteri.tr",
  host: "sira.zeytindefteri.tr",
  pathname: cfg.pathname,
  search: cfg.search || "",
  hash: cfg.hash || "",
  href: "https://sira.zeytindefteri.tr" + cfg.pathname + (cfg.search || "") + (cfg.hash || ""),
  replace(u) { yonlendirmeler.push(String(u)); },
  reload() { reloadSayi++; },
};

globalThis.document = document;
globalThis.localStorage = localStorage;
globalThis.sessionStorage = sessionStorage;
globalThis.location = loc;
globalThis.history = { replaceState(_s, _t, u) { if (u) loc.hash = String(u); }, pushState(_s, _t, u) { if (u) loc.hash = String(u); } };
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Chrome/131.0", onLine: !cfg.agYok }, configurable: true });
const zamanlayicilar = [];
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
globalThis.setTimeout = (fn, ms) => {
  const id = zamanlayicilar.length + 1;
  zamanlayicilar.push({ id, fn, ms });
  return id;
};
globalThis.clearTimeout = () => {};
globalThis.window = {
  document,
  localStorage,
  sessionStorage,
  location: loc,
  history: globalThis.history,
  navigator: globalThis.navigator,
  crypto: globalThis.crypto,
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  scrollTo() {},
  print() {},
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  setInterval: globalThis.setInterval,
  clearInterval: globalThis.clearInterval,
};

process.on("uncaughtException", (e) => hatalar.push("uncaught:" + (e && e.stack ? e.stack.split("\\n")[0] : String(e))));
process.on("unhandledRejection", (e) => hatalar.push("rejection:" + (e && e.message ? e.message : String(e))));

let bekleyenResolve = null;
let gunCagri = 0;
globalThis.fetch = async (url) => {
  const yol = String(url);
  const yanit = (status, nesne) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => nesne,
    text: async () => (nesne === null || nesne === undefined ? "" : JSON.stringify(nesne)),
  });
  if (yol.startsWith("/api/yaghane/gun")) {
    const idx = gunCagri++;
    const adim = cfg.gunAdimlari[Math.min(idx, cfg.gunAdimlari.length - 1)];
    if (cfg.ilkGunBeklet && idx === 0) {
      await new Promise((res) => { bekleyenResolve = res; });
    }
    if (adim.hata) throw new Error("ag yok");
    return yanit(adim.status, adim.body);
  }
  if (yol.startsWith("/api/yaghane/rapor")) return yanit(200, { gunler: [], toplam: { gelen: 0, gelen_kg: 0, islenen: 0, yag_kg: 0, iptal: 0, yagsiz: 0 } });
  if (yol.startsWith("/api/yaghane/uretici")) return yanit(200, { ureticiler: [] });
  if (yol.startsWith("/api/yaghane/kullanicilar")) return yanit(200, { kullanicilar: [] });
  if (yol.startsWith("/api/yaghane/destek/talep")) return yanit(200, { talep: null, ekranlar: [] });
  if (yol.startsWith("/api/yaghane/hata")) return yanit(204, null);
  return yanit(200, {});
};

const bekle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r));
};

function anlik() {
  const acilisMetin = document.getElementById("acilis-metin");
  const yenile = document.getElementById("acilis-yenile");
  const ist = document.getElementById("istasyon");
  const yi = document.getElementById("yagci-istasyon");
  const nobet = document.getElementById("nobet-ekran");
  const anahtarUyari = document.getElementById("anahtar-uyari");
  const bekleyen = document.getElementById("bekleyen");
  return {
    yeniPanel: htmlEl.classList.contains("yeni-panel"),
    panelHazir: htmlEl.classList.contains("panel-hazir"),
    acilisBekliyor: htmlEl.classList.contains("acilis-bekliyor"),
    acilisHata: htmlEl.classList.contains("acilis-hata"),
    acilisMalaksor: htmlEl.classList.contains("acilis-malaksor"),
    cihazOturumu: htmlEl.classList.contains("cihaz-oturumu"),
    acilisMetin: acilisMetin ? acilisMetin.textContent : "",
    yenileVar: Boolean(yenile),
    istasyonAcik: Boolean(bodyEl.classList.contains("istasyon-acik") && ist && !ist.classList.contains("gizli")),
    ustaAcik: Boolean(ist && ist.classList.contains("usta") && !ist.classList.contains("gizli")),
    yagciAcik: Boolean(htmlEl.classList.contains("yagci-istasyon-acik") && yi),
    nobetAcik: Boolean(htmlEl.classList.contains("nobet-ekran-acik") && nobet),
    anahtarUyariGorunur: Boolean(anahtarUyari && !anahtarUyari.classList.contains("gizli")),
    yeniAcVar: Boolean(document.getElementById("yeni-ac")),
    cikisVar: Boolean(document.getElementById("cikis")),
    bekleyenMetin: bekleyen ? bekleyen.textContent : "",
    sayfa: htmlEl.dataset.sayfa || "",
    ls: Object.fromEntries(lsMap.entries()),
  };
}

if (cfg.acilisJs) {
  new Function(readFileSync(cfg.acilisJs, "utf8"))();
}
const ilkBoyama = anlik();

await import(pathToFileURL(cfg.girisJs).href);
await bekle();
const gunOncesi = anlik();

let onSnSonra = null;
if (cfg.onSnTetikle) {
  const z = zamanlayicilar.find((x) => x.ms === 10000);
  if (z) z.fn();
  onSnSonra = anlik();
  if (cfg.yenidenDeneTikla) {
    const b = document.getElementById("acilis-yenile");
    if (b) b.click();
  }
}

if (cfg.ilkGunBeklet && bekleyenResolve) {
  bekleyenResolve();
  await bekle();
}
const sonuc = anlik();
console.log(JSON.stringify({ hatalar, yonlendirmeler, reloadSayi, ilkBoyama, gunOncesi, onSnSonra, sonuc }));
`;

function kosSenaryo(cfg) {
  const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", altBetik], {
    env: { ...process.env, TEST_CFG: JSON.stringify(cfg) },
    encoding: "utf8",
  });
  check(r.status === 0, "alt süreç 0 (" + cfg.ad + "): " + (r.stderr || "").trim());
  const son = (r.stdout || "").trim().split("\n").pop() || "{}";
  return JSON.parse(son);
}

const T = Date.now();
function gunVeri({ rol = "havuzcu", cihaz = null, destek = false, goz = null, kabulAcik = false, istasyonAcik = true, havuzBicim = false, anahtarIzi = "IZ123456" } = {}) {
  const v = {
    simdi: T,
    gun: "2026-12-28",
    saat: "13:00",
    web_surum: SURUM,
    yaghane: { id: 1, ad: "Ortahan Yağhane", kisa_ad: "ortahan" },
    ben: { kullanici_adi: destek ? "destek" : "usta", rol },
    ayar: {
      anahtar_izi: anahtarIzi,
      kapasite_kg_saat: 1200,
      gun_baslangic: "05:00",
      yag_birimi: "litre",
      kasa_acik: false,
      kantar_acik: true,
      kabul: { goc: true, acik: kabulAcik, box_dara_kg: 32, sezon_randiman: 5 },
      istasyon: { goc: true, acik: istasyonAcik, havuz_sayisi: 1, goz_sayisi: 0, fis_turu: "etiket58" },
      dolum: { goc: true, yesil_bidon_lt: 55 },
    },
    ozet: { bekleyen: 2, isleniyor: 1, bekleyen_kg: 900, islenen_kg: 400, yag_kg: 80, biter: "14:30" },
    istek_bugun: 5,
    isabet: null,
    sira: [
      { id: 10, sira_no: 1, kod: "1234", durum: "isleniyor", konum: 1, kap: "kasa", kasa: 10, kg: 400, gelis: T - 300000, baslama: T - 120000 },
      { id: 11, sira_no: 2, kod: "5678", durum: "sirada", konum: 2, kap: "kasa", kasa: 12, kg: 500, gelis: T - 60000 },
    ],
    kabuller: [],
    yetki: { goc: true, yonetim_patron: 0, ben_patron: false },
  };
  if (cihaz) {
    v.cihaz = cihaz;
  }
  if (destek) {
    v.destek = true;
    v.destek_bitis = T + 7200000;
  }
  if (goz) {
    v.goz = goz;
  }
  if (havuzBicim) {
    v.havuz_bicim = 1;
  }
  return v;
}

// 4a) Kilitli havuz + yavaş /gun → 10 sn hata + Yeniden dene → geç gelen cevap hatayı kaldırır ve istasyon açılır
{
  const r = kosSenaryo({
    ad: "kilitli havuz yavaş /gun ve geç cevap",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "havuz", zs_cihaz_kisa_ad: "ortahan", zs_anahtar_ortahan: "SIR" },
    ilkGunBeklet: true,
    onSnTetikle: true,
    yenidenDeneTikla: true,
    gunAdimlari: [{ status: 200, body: gunVeri({ cihaz: { id: 3, rol: "havuz", ad: "Havuz 1", anahtarli: true }, havuzBicim: true }) }],
  });
  esit(r.hatalar, [], "havuz yavaş: 0 JS hatası");
  check(r.ilkBoyama.acilisBekliyor && r.ilkBoyama.cihazOturumu && r.ilkBoyama.acilisMetin === "Havuz ekranı açılıyor…", "havuz ilk boyama açılış ekranı");
  check(r.gunOncesi.acilisBekliyor && !r.gunOncesi.istasyonAcik, "havuz /gun öncesi açılış ekranı durur");
  check(r.onSnSonra.acilisBekliyor && r.onSnSonra.acilisHata && r.onSnSonra.acilisMetin === "Açılamadı. İnterneti kontrol edin." && r.onSnSonra.yenileVar, "havuz 10 sn sonrası hata + Yeniden dene");
  esit(r.reloadSayi, 1, "havuz Yeniden dene reload çağırır");
  check(!r.sonuc.acilisBekliyor && !r.sonuc.acilisHata && !r.sonuc.yenileVar && r.sonuc.istasyonAcik, "havuz geç gelen başarılı çizim hatayı kaldırır ve istasyonu açar");
  check(!r.sonuc.yeniAcVar && !r.sonuc.cikisVar, "havuz kilitli DOM temizlendi");
  esit(r.sonuc.ls.zs_anahtar_ortahan, "SIR", "havuz anahtar silinmedi");
}

// 4b) Kilitli havuz + kayıtlı Malaksör
{
  const r = kosSenaryo({
    ad: "kilitli havuz Malaksör",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "havuz", zd_istasyon: "malaksor" },
    gunAdimlari: [{ status: 200, body: gunVeri({ cihaz: { id: 3, rol: "havuz", ad: "Havuz 1", anahtarli: true }, havuzBicim: true, goz: { akis: true, yag: true, adet: 4, hedef_kg: 700, en_cok_kg: 1000, sure_dk: 75, atama: [] } }) }],
  });
  esit(r.hatalar, [], "malaksör: 0 JS hatası");
  check(r.ilkBoyama.acilisMalaksor && r.ilkBoyama.acilisMetin === "Malaksör açılıyor…", "malaksör açılış metni");
  check(!r.sonuc.acilisBekliyor && r.sonuc.ustaAcik, "malaksör açılınca açılış ekranı kalkar");
}

// 4c) Kilitli dolum (Yağcı istasyonu) + anahtar uyarısı
{
  const r = kosSenaryo({
    ad: "kilitli dolum yağcı",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "dolum" },
    gunAdimlari: [{ status: 200, body: gunVeri({ cihaz: { id: 4, rol: "dolum", ad: "Yağcı", anahtarli: true }, kabulAcik: true }) }],
  });
  esit(r.hatalar, [], "dolum yağcı: 0 JS hatası");
  check(r.ilkBoyama.acilisBekliyor && r.ilkBoyama.acilisMetin === "Yağcı ekranı açılıyor…", "dolum ilk boyama metni");
  check(!r.sonuc.acilisBekliyor && r.sonuc.yagciAcik, "dolum yağcı açılınca açılış ekranı kalkar");
  check(r.sonuc.anahtarUyariGorunur, "dolum anahtarsızken anahtar uyarısı bugünkü gibi kurulur");
}

// 4d) Ağ yok + saklı liste VAR (havuz_bicim: 1) vs YOK
{
  const sakli = gunVeri({ cihaz: { id: 3, rol: "havuz", ad: "Havuz 1", anahtarli: false }, havuzBicim: true });
  const rVar = kosSenaryo({
    ad: "havuz ağ yok saklı liste var",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    agYok: true,
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "havuz", zs_son_liste: JSON.stringify(sakli) },
    gunAdimlari: [{ hata: true }],
  });
  check(!rVar.sonuc.acilisBekliyor && rVar.sonuc.istasyonAcik, "ağ yok + saklı liste var → çevrimdışı istasyon açılır ve açılış kalkar");

  const rYok = kosSenaryo({
    ad: "havuz ağ yok saklı liste yok",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    agYok: true,
    onSnTetikle: true,
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "havuz", zs_anahtar_ortahan: "SIR" },
    gunAdimlari: [{ hata: true }],
  });
  check(rYok.sonuc.acilisBekliyor && rYok.sonuc.acilisHata && rYok.sonuc.yenileVar && !rYok.sonuc.istasyonAcik, "ağ yok + saklı liste yok → açılış ekranı kalır, 10 sn sonra hata ve Yeniden dene");
  esit([rYok.sonuc.ls.zs_cihaz_rol, rYok.sonuc.ls.zs_anahtar_ortahan], ["havuz", "SIR"], "ağ yokken cihaz ve anahtar silinmez");
}

// 4e) 401 (iptal değil) vs 401 CIHAZ_IPTAL
{
  const r401 = kosSenaryo({
    ad: "dolum 401 iptal değil",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    onSnTetikle: true,
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "dolum", zs_anahtar_ortahan: "SIR" },
    gunAdimlari: [{ status: 401, body: { hata: "OTURUM_YOK" } }],
  });
  esit(r401.yonlendirmeler, [], "kilitli cihaz normal 401'de girişe atmaz");
  esit([r401.sonuc.ls.zs_cihaz_rol, r401.sonuc.ls.zs_anahtar_ortahan], ["dolum", "SIR"], "normal 401 anahtarı ve cihazı silmez");
  check(r401.sonuc.acilisBekliyor && r401.sonuc.acilisHata, "normal 401'de boş liste sızmaz, 10 sn'de hata çıkar");

  const rIptal = kosSenaryo({
    ad: "dolum 401 CIHAZ_IPTAL",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "dolum", zs_anahtar_ortahan: "SIR" },
    gunAdimlari: [{ status: 401, body: { hata: "CIHAZ_IPTAL" } }],
  });
  esit(rIptal.yonlendirmeler, ["/kur/?iptal=1"], "CIHAZ_IPTAL /kur/?iptal=1'e döner");
  esit([rIptal.sonuc.ls.zs_cihaz_rol, rIptal.sonuc.ls.zs_anahtar_ortahan], [undefined, undefined], "CIHAZ_IPTAL anahtar ve cihaz işaretini siler");
}

// 4f) Nöbet seçimi (ortak cihaz)
{
  const rNobet = kosSenaryo({
    ad: "havuz ortak cihaz nöbet seçimi",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "havuz" },
    gunAdimlari: [{ status: 200, body: gunVeri({ cihaz: { id: 3, rol: "havuz", ad: "Havuz 1", anahtarli: false, ortak: true, nobet: null }, havuzBicim: true }) }],
  });
  check(!rNobet.sonuc.acilisBekliyor && rNobet.sonuc.nobetAcik, "ortak cihazda nöbet seçimi açılır ve açılış ekranı kalkar");
}

// 4g) Normal havuzcu (parolayla giriş): liste aynen kalır, ilk veri gelmeden Yükleniyor…, 401 girişe döner
{
  const rNorm = kosSenaryo({
    ad: "normal havuzcu",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: {},
    ilkGunBeklet: true,
    gunAdimlari: [{ status: 200, body: gunVeri({ istasyonAcik: false }) }],
  });
  check(!rNorm.ilkBoyama.acilisBekliyor && !rNorm.ilkBoyama.cihazOturumu, "normal havuzcu açılış ekranı göstermez");
  esit(rNorm.gunOncesi.bekleyenMetin, "Yükleniyor…", "normal havuzcu ilk veri gelene kadar Yükleniyor…");
  esit(rNorm.sonuc.bekleyenMetin, "2 kişi", "normal havuzcu veri gelince sayılar çizilir");
  check(rNorm.sonuc.yeniAcVar && rNorm.sonuc.cikisVar, "normal havuzcu düğmeleri durur");

  const rNorm401 = kosSenaryo({
    ad: "normal havuzcu 401",
    htmlYol: join(yag, "havuzcu.html"),
    acilisJs: join(js, "havuzcuAcilis.js"),
    girisJs: join(js, "havuzcu.js"),
    pathname: "/yaghane/havuzcu.html",
    localStorage: {},
    gunAdimlari: [{ status: 401, body: { hata: "OTURUM_YOK" } }],
  });
  esit(rNorm401.yonlendirmeler, ["/yaghane/"], "normal havuzcu 401 giriş sayfasına döner");
}

// 4h) Ofis: ?gorunum=eski, ?gorunum=yeni#kantar ve kilitli kantar cihazı
{
  const rOfis = kosSenaryo({
    ad: "ofis ?gorunum=yeni#kantar",
    htmlYol: join(yag, "ofis.html"),
    acilisJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    search: "?gorunum=yeni",
    hash: "#kantar",
    localStorage: { zd_gorunum: "eski", zs_gorunum: "eski" },
    gunAdimlari: [{ status: 200, body: gunVeri({ rol: "ofis" }) }],
  });
  esit(rOfis.hatalar, [], "ofis ?gorunum=yeni#kantar: 0 JS hatası");
  check(rOfis.sonuc.yeniPanel && rOfis.sonuc.panelHazir && rOfis.sonuc.sayfa === "kantar", "ofis ?gorunum=yeni#kantar yeni panelde Kantar sayfasını açar");
  esit([rOfis.sonuc.ls.zd_gorunum, rOfis.sonuc.ls.zs_gorunum], [undefined, undefined], "ofis eski görünüm kayıtları silindi");

  const rKantar = kosSenaryo({
    ad: "kilitli kantar cihazı yavaş /gun ve geç cevap",
    htmlYol: join(yag, "ofis.html"),
    acilisJs: join(js, "gorunum.js"),
    girisJs: join(js, "ofis.js"),
    pathname: "/yaghane/ofis.html",
    localStorage: { zs_cihaz_kurulu: "1", zs_cihaz_rol: "kantar", zd_gorunum: "eski" },
    ilkGunBeklet: true,
    onSnTetikle: true,
    gunAdimlari: [{ status: 200, body: gunVeri({ rol: "ofis", cihaz: { id: 7, rol: "kantar", ad: "Kantar 1", anahtarli: true } }) }],
  });
  esit(rKantar.hatalar, [], "kilitli kantar: 0 JS hatası");
  check(rKantar.ilkBoyama.yeniPanel && !rKantar.ilkBoyama.panelHazir && rKantar.ilkBoyama.acilisMetin === "Panel açılıyor…", "kantar ilk boyama Panel açılıyor…");
  check(!rKantar.gunOncesi.panelHazir && rKantar.onSnSonra.acilisHata && rKantar.onSnSonra.yenileVar, "kantar 10 sn sonrası hata + Yeniden dene");
  check(rKantar.sonuc.panelHazir && !rKantar.sonuc.acilisHata && !rKantar.sonuc.yenileVar && rKantar.sonuc.sayfa === "kantar", "kantar geç cevap gelince hata kalkar ve kantar ekranı açılır");
}

// ===================================================================== 5) Commit 2: eski ofis görünümü temizlik denetimi
{
  const oku = (dizin, ad) => readFileSync(join(dizin, ad), "utf8");
  const ofJs = oku(js, "ofis.js");
  const panelJs = oku(js, "panel.js");
  const menuJs = oku(js, "panel-menu.js");
  const sahaJs = oku(js, "saha.js");
  const sahaHesapJs = oku(js, "sahaHesap.js");
  const smsJs = oku(js, "sms.js");
  const yetkiJs = oku(js, "yetki.js");
  const aracJs = oku(js, "aracPanel.js");
  const dolumJs = oku(js, "dolumAyar.js");
  const kabulJs = oku(js, "kabulPanel.js");
  const kantarJs = oku(js, "kantarPanel.js");
  const personelJs = oku(js, "personelPanel.js");
  const izJs = oku(js, "izPanel.js");
  const yardimCss = oku(yag, "yardim.css");
  const cihazCss = oku(yag, "cihaz.css");
  const cihazEkranJs = oku(js, "cihazEkran.js");
  const swJs = oku(yag, "sw.js");

  check(!ofJs.includes("izPanelBaglaEski") && !ofJs.includes("eski-gorunum") && !ofJs.includes("?gorunum=yeni#teslim/"), "ofis.js eski görünüm dalları ve yönlendirmeleri kalktı");
  check(!ofJs.includes("yeni panel görünümünde yapın"), "ofis.js anlamsız yeni panel yönlendirme yazısı kalktı");
  check(ofJs.includes("function eskiKantarHazirla()"), "kantar güvenliği için eskiKantarHazirla korundu");
  check(!aracJs.includes("eskiAyarKap") && !dolumJs.includes("eskiAyarKap") && !kabulJs.includes("eskiAyarKap") && !kantarJs.includes("eskiAyarKap"), "ayar modüllerinde eskiAyarKap kalmadı");
  check(!kantarJs.includes("kantar-ayar-dugme-eski"), "kantarPanel.js eski görünüm düğme kimliği kalktı");
  check(!personelJs.includes("eskiKap") && !izJs.includes("eskiKap") && !izJs.includes("izPanelBaglaEski"), "personelPanel ve izPanel eski görünüm kapları kalktı");
  check(!smsJs.includes("yeniGorunumMu") && !panelJs.includes("yeniGorunumMu") && !sahaJs.includes("yeniGorunumMu"), "gereksiz yeniGorunumMu kontrolleri kalktı");
  check(!menuJs.includes("adresGorunumu") && !menuJs.includes("gorunumAktar") && !menuJs.includes("GORUNUM_ANAHTARI"), "panel-menu.js eski görünüm dışa aktarımları kalktı");
  check(!yetkiJs.includes("kartGorunurMu") && !yetkiJs.includes("kantar-ayar-dugme-eski"), "yetki.js eski görünüm görünürlük dalları kalktı");
  check(!sahaHesapJs.includes("yeniPanel"), "sahaHesap.js yeniPanel parametresi kalktı");
  check(!yardimCss.includes(".yardim-menu-dugme.eski-gorunum") && !cihazCss.includes(".iz-eski-kap") && !cihazCss.includes("#gorunum-dugme"), "CSS yalnız eski görünüme ait kesin kurallar kalktı");
  check(cihazEkranJs.includes("KANTAR_YASAK_SECICILER"), "kantar savunma amaçlı seçici listesi korundu");
  const swYollar = [...swJs.matchAll(/"(\/[^"]+)"/g)].map((m) => m[1]).filter((y) => !y.endsWith("/"));
  const eksikSw = swYollar.filter((y) => !existsSync(join(web, y.slice(1))));
  esit(eksikSw, [], "sw.js önbellek listesindeki tüm dosyalar diskte mevcut");
}

console.log((bad ? "FAIL " + bad + "/" : "PASS ") + (n - bad) + "/" + n + " YD71 açılış ve tek panel (web)");
process.exit(bad ? 1 : 0);
