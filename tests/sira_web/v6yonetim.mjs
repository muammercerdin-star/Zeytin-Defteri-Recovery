// YD7 web testleri: v6 "Yönetim" (makine, ayarlar, fabrika anahtarı, kullanıcılar, sistem & kullanım, menü sadeleştirme).
// Saf yardımcılar (v6YonetimHesap.js) sabit örneklerle; kurulum gerçek v6Yonetim.js ile küçük bir sahte DOM üzerinde;
// eski görünümün değişmediği, CSS kapsamı, CSP ve yasaklar kaynak üzerinden. Rastgele veri yok; her çalıştırmada aynı sonuç.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

const H = await yukle("v6YonetimHesap.js");
const M = await yukle("panel-menu.js");
const mimari = oku(root, "docs/yaghane-mimari.md");

// ---------------------------------------------------------------- 1) Saf yardımcılar
{
  esit(H.v6Yonlendirme("#kayitlar"), { sayfa: "rapor", sekme: "kayitlar" }, "yönlendirme: #kayitlar → Raporlar / Kayıtlar");
  esit(H.v6Yonlendirme("kayitlar"), { sayfa: "rapor", sekme: "kayitlar" }, "yönlendirme: # olmadan da");
  esit([H.v6Yonlendirme("#kasa"), H.v6Yonlendirme(""), H.v6Yonlendirme(null), H.v6Yonlendirme("#teslim/12")], [null, null, null, null], "yönlendirme: öteki adresler aynen");
  esit(H.v6Yonlendirme("#masraflar"), null, "yönlendirme: #masraflar sayfası aynen çalışır, yönlendirilmez (karar M/a)");
  esit([H.v6SayfaAdi("kullanim"), H.v6SayfaAdi("ayarlar")], ["Sistem & Kullanım", null], "başlık: yalnız kullanim yeni adla");
  esit(H.V6_GIZLI_OGELER, ["kayitlar", "masraflar"], "menü: v6'da gizlenen öğeler (Masraflar karar M/a)");
  esit([H.v6MenuAnaOgesi("masraflar"), H.v6MenuAnaOgesi("kasa"), H.v6MenuAnaOgesi(undefined)], ["kasa", null, null], "menü: Masraflar sayfasında Kasa seçili");
  esit(H.MASRAF_DOKUM, { href: "#masraflar", ad: "Dönemlik masraf dökümü →", filtre: "masraflar" }, "masraf dökümü bağlantısı");
  const dg = (secili) => ["hepsi", "girisler", "masraflar", "nakit", "banka"].map((f) => ({ filtre: f, basili: f === secili }));
  esit(["masraflar", "hepsi", "banka", null].map((f) => H.masrafDokumuGosterilsinMi(dg(f))), [true, false, false, false], "masraf dökümü: yalnız Masraflar süzgeci basılıyken");
  esit([H.masrafDokumuGosterilsinMi([]), H.masrafDokumuGosterilsinMi(null)], [false, false], "masraf dökümü: düğme yoksa yok");

  esit(H.parmakIziYaz("abcdEFGH123"), "abcd EFGH 123", "parmak izi: 4'lü gruplar");
  esit([H.parmakIziYaz(""), H.parmakIziYaz(null)], ["—", "—"], "parmak izi: yoksa —");
  esit(["tamam", "kurulmadi", "yok", null].map((d) => H.anahtarDurumMetni(d).tur), ["tamam", "yok", "uyari", "bekle"], "anahtar durumu türleri");
  check(H.anahtarDurumMetni("tamam").metin.includes("İsim kilidi"), "anahtar durumu: açık metni");

  const yenileme = H.YENILEME_UYARISI.join(" ");
  check(yenileme.includes("yeniden şifrelenmez"), "yenileme uyarısı: kayıtların yeniden şifrelenmediği yazar");
  check(!/otomatik/i.test(yenileme) && !/yeniden şifrelenir\b/.test(yenileme), "yenileme uyarısı: 'otomatik yeniden şifrelenir' gibi yanlış cümle yok");
  check(yenileme.includes("okunamaz") && yenileme.includes("QR"), "yenileme uyarısı: mevcut davranış (okunamaz, yeniden aktarım)");

  esit(["patron", "ofis · sen", "havuzcu", "", "x"].map((t) => H.rolRozeti(t).ad), ["Patron", "Ofis", "Havuzcu", "—", "x"], "rol rozeti");

  const serbest = H.yetkiMatrisi({ goc: true, yonetim_patron: 0 });
  const kisitli = H.yetkiMatrisi({ goc: true, yonetim_patron: 1 });
  const gocsuz = H.yetkiMatrisi({ goc: false, yonetim_patron: 1 });
  esit(serbest.map((r) => r.rol), ["patron", "ofis", "havuzcu"], "matris: üç rol");
  check(serbest[1].maddeler[2].var === true && kisitli[1].maddeler[2].var === false, "matris: yönetim_patron 1 iken ofis yönetemez");
  check(gocsuz[1].maddeler[2].var === true, "matris: göç yoksa her şey 0 sayılır (YD1)");
  const yonetim = serbest[0].maddeler[1].metin;
  for (const s of ["kullanıcı ekleme/silme", "başkasının şifresi", "fabrika anahtarı", "SMS ayarı", "makine tanımı", "kapasite/tarife", "kap fiyatları", "modül açma-kapama"]) {
    check(yonetim.includes(s), "matris: YD1 kısıtlı iş listede: " + s);
  }
  const ofisGunluk = serbest[1].maddeler[0].metin;
  for (const s of ["teslim", "tahsilat", "cari", "kasa", "masraf", "gün sonu", "stok", "kantar tartımı", "bakım kaydı"]) {
    check(ofisGunluk.includes(s), "matris: YD1'e göre ofiste açık: " + s);
  }
  check(mimari.includes("`POST /kullanicilar`, `PUT /kullanicilar/:id/sifre`") && mimari.includes("`PUT /anahtar`, `PUT /sms/ayar`"), "matris: mimari YD1 uç listesi belgede (kaynak)");
  check(serbest[0].maddeler[2].metin.includes("yalnız patron"), "matris: yönetim yetkisini yalnız patron değiştirir");
  check(!JSON.stringify(serbest).includes("Pasif"), "matris: pasife alma yok");

  const i0 = H.isabetOzeti(null);
  esit(i0.deger, "—", "isabet: ölçüm yok → —");
  const i1 = H.isabetOzeti({ n: 18, ort_mutlak_dk: 88, ort_isaretli_dk: 82 });
  esit([i1.deger, i1.alt], ["±88 dk sapma", "18 işlemde ortalama; ortalama 82 dk geç başladı"], "isabet: ofis.js kuralı (geç)");
  esit(H.isabetOzeti({ n: 3, ort_mutlak_dk: 7, ort_isaretli_dk: -6 }).alt, "3 işlemde ortalama; ortalama 6 dk erken başladı", "isabet: erken");
  esit(H.surumBul(["zs-9", "zs-35", "zs-34", "baska"]), "zs-35", "sürüm: en büyük zs-NN");
  esit([H.surumBul([]), H.surumBul(null)], ["—", "—"], "sürüm: önbellek yoksa —");
  esit(H.baglantiOzeti(true, "").deger, "Çevrimiçi", "bağlantı: çevrimiçi");
  check(H.baglantiOzeti(false, "● 2 bekliyor").alt.includes("2 bekliyor"), "bağlantı: saha rozet metni");

  esit(H.modulSatirlari({ kasa_acik: 1, kantar_acik: 0, bakim_acik: 1, stok_acik: 1 }).map((m) => m.durum), ["Açık", "Kapalı", "Açık", "Açık"], "modüller: durum");
  esit(H.modulSatirlari(null).map((m) => m.acik), [false, false, false, false], "modüller: ayar yoksa kapalı");

  // Kısayollar yalnız kodda olanlar.
  esit(["F2", "/", "Escape"].map((key) => M.kisayolEylemi({ key, target: null })), ["yeni", "ara", "kapat"], "kısayollar panel-menu.js ile aynı");
  esit(H.KISAYOLLAR.map((k) => k.tus), ["F2", "/", "Alt + Shift + 3", "Esc", "?saha=1"], "kısayol listesi");

  // Saklama: metinler mimari belgeyle birebir.
  esit(H.SAKLAMA_KURALLARI.map((r) => r.ad), ["Şifreli isimler", "Liste maskeleri ve sıra sayfası özeti", "Sıra satırları", "SMS için telefon numarası", "Onaylı üretici telefonu"], "saklama: beş kural (YD19.4 ad ile maske ayrı)");
  check(H.SAKLAMA_KURALLARI[4].metin === "Şifreli, silinene kadar; Telefonu sil ya da pasif üretici temizliği (90/180/365 gün) ile silinir.", "saklama: YD2 üretici telefonu metni");
  for (const r of H.SAKLAMA_KURALLARI) {
    check(mimari.includes(r.metin), "saklama: metin docs/yaghane-mimari.md'de birebir: " + r.ad);
  }
  check(mimari.includes("son 90 / 180 / 365 gündür") && mimari.includes("24 saat") && mimari.includes("90 gün"), "saklama: kaynak kurallar belgede (YD2, AGENTS istisnası)");
  check(!("YD4_GELECEK" in H), "YD4 iç kodu kaldırıldı (YD17.2 C2)");
}

// ---------------------------------------------------------------- 2) Sahte DOM
class Sinif extends Set {
  contains(x) {
    return this.has(x);
  }
  remove(...x) {
    x.forEach((y) => this.delete(y));
  }
  add(...x) {
    x.forEach((y) => Set.prototype.add.call(this, y));
  }
  toggle(x, zorla) {
    const ac = zorla === undefined ? !this.has(x) : Boolean(zorla);
    if (ac) {
      Set.prototype.add.call(this, x);
    } else {
      this.delete(x);
    }
    return ac;
  }
}
const gozculer = [];
function bildir(hedef, eklenen, silinen) {
  for (const g of gozculer.filter((x) => x.hedefler.includes(hedef))) {
    g.kuyruk.push({ addedNodes: eklenen, removedNodes: silinen });
    queueMicrotask(() => g.bosalt());
  }
}
class SahteGozcu {
  constructor(geri) {
    Object.assign(this, { geri, kuyruk: [], hedefler: [] });
  }
  observe(hedef) {
    this.hedefler.push(hedef);
    if (!gozculer.includes(this)) {
      gozculer.push(this);
    }
  }
  bosalt() {
    if (this.kuyruk.length) {
      this.geri(this.kuyruk.splice(0));
    }
  }
}
function basitUyar(o, sec) {
  const oz = /\[data-([\w-]+)="([^"]*)"\]$/.exec(sec);
  if (oz) {
    return o.dataset[oz[1]] === oz[2] && basitUyar(o, sec.slice(0, oz.index));
  }
  const m = /^([a-z0-9]*)((?:#[\w-]+)?)((?:\.[\w-]+)*)$/i.exec(sec);
  if (!m) {
    return false;
  }
  if (m[1] && o.tagName !== m[1].toUpperCase()) {
    return false;
  }
  if (m[2] && o.id !== m[2].slice(1)) {
    return false;
  }
  return m[3].split(".").filter(Boolean).every((c) => o.classList.contains(c));
}
class Oge {
  constructor(etiket) {
    Object.assign(this, { tagName: etiket.toUpperCase(), nodeType: 1, children: [], parentElement: null, dataset: {}, classList: new Sinif(), id: "", metin: "", oznitelik: {}, dinleyici: {} });
  }
  set className(v) {
    this.classList = new Sinif(String(v).split(/\s+/).filter(Boolean));
  }
  get className() {
    return [...this.classList].join(" ");
  }
  set textContent(v) {
    const eski = this.children.splice(0);
    eski.forEach((c) => (c.parentElement = null));
    this.metin = String(v);
    bildir(this, [], eski);
  }
  get textContent() {
    return this.metin + this.children.map((c) => c.textContent).join("");
  }
  get firstElementChild() {
    return this.children[0] || null;
  }
  ekle(i, liste) {
    const yeni = liste.filter((x) => x instanceof Oge);
    for (const x of yeni) {
      if (x.parentElement) {
        x.remove();
      }
    }
    const yer = Math.min(i, this.children.length);
    yeni.forEach((x) => (x.parentElement = this));
    this.children.splice(yer, 0, ...yeni);
    bildir(this, yeni, []);
  }
  append(...a) {
    this.ekle(this.children.length, a);
  }
  prepend(...a) {
    this.ekle(0, a);
  }
  after(...a) {
    const u = this.parentElement;
    u.ekle(u.children.indexOf(this) + 1, a);
  }
  before(...a) {
    const u = this.parentElement;
    u.ekle(u.children.indexOf(this), a);
  }
  replaceWith(y) {
    const u = this.parentElement;
    const i = u.children.indexOf(this);
    this.remove();
    u.ekle(i, [y]);
  }
  remove() {
    const u = this.parentElement;
    u.children.splice(u.children.indexOf(this), 1);
    this.parentElement = null;
    bildir(u, [], [this]);
  }
  setAttribute(a, d) {
    this.oznitelik[a] = d;
  }
  getAttribute(a) {
    return this.oznitelik[a] === undefined ? null : this.oznitelik[a];
  }
  addEventListener(tur, f) {
    (this.dinleyici[tur] = this.dinleyici[tur] || []).push(f);
  }
  tikla() {
    (this.dinleyici.click || []).forEach((f) => f());
  }
  scrollIntoView() {}
  tumu() {
    return this.children.flatMap((c) => [c, ...c.tumu()]);
  }
  ataMi(o) {
    for (let p = o.parentElement; p; p = p.parentElement) {
      if (p === this) {
        return true;
      }
    }
    return false;
  }
  querySelectorAll(sec) {
    if (sec.startsWith(":scope > ")) {
      return this.children.filter((c) => basitUyar(c, sec.slice(9)));
    }
    const parcalar = sec.split(" ");
    let adaylar = this.tumu().filter((c) => basitUyar(c, parcalar[0]));
    for (const p of parcalar.slice(1)) {
      adaylar = this.tumu().filter((c) => basitUyar(c, p) && adaylar.some((a) => a.ataMi(c)));
    }
    return adaylar;
  }
  querySelector(sec) {
    return this.querySelectorAll(sec)[0] || null;
  }
}
const yeni = (e, sinif, id, metin) => {
  const o = new Oge(e);
  o.className = sinif || "";
  o.id = id || "";
  if (metin) {
    o.metin = metin;
  }
  return o;
};
const html = yeni("html");
const govde = yeni("body");
html.append(govde);
const adres = { hash: "#kayitlar" };
const gecmis = [];
const pencere = {};
globalThis.document = {
  documentElement: html,
  title: "",
  createElement: (e) => new Oge(e),
  getElementById: (id) => html.tumu().find((x) => x.id === id) || null,
  querySelector: (sec) => html.querySelector(sec),
  querySelectorAll: (sec) => html.querySelectorAll(sec),
};
globalThis.window = { location: adres, addEventListener: (tur, f) => (pencere[tur] = f) };
globalThis.history = {
  replaceState: (_d, _b, yeniAdres) => {
    gecmis.push(yeniAdres);
    adres.hash = yeniAdres;
  },
};
globalThis.MutationObserver = SahteGozcu;
const bekle = () => new Promise((r) => setTimeout(r, 0));
let P_YD6 = null;
const v6Cocuklar = (kap) => kap.children.filter((c) => c.dataset.v6 !== undefined).map((c) => c.id);

function sayfa(id, ...ic) {
  const k = yeni("section", "panel-sayfa");
  k.dataset.sayfa = id;
  k.append(...ic);
  govde.append(k);
  return k;
}
function kullaniciSatiri(ad, rol, ben, dugmeli) {
  const s = yeni("div", "kullanici-satir");
  s.dataset.ben = ben ? "1" : "0";
  const a = yeni("div", "ad");
  a.append(yeni("strong", "", "", ad), yeni("div", "rol", "", rol + (ben ? " · sen" : "")));
  s.append(a);
  if (dugmeli) {
    s.append(yeni("button", "kucuk", "", "Şifre değiştir"));
  }
  return s;
}

{
  // Eski görünüm: v6YonetimKur yalnız v6Kabuk.v6Kur'dan, o da yalnız yeni görünümde (panel.js kur) çağrılır.
  const kabuk = oku(js, "v6Kabuk.js");
  check(/export function v6Kur\(kaplar\) \{[\s\S]*v6YonetimKur\(kaplar\);[\s\S]*\n\}\n/.test(kabuk), "v6Kabuk: v6YonetimKur yalnız v6Kur içinde");
  check(oku(js, "panel.js").includes("v6Kur(panel.kaplar);"), "panel.js: v6Kur yalnız kur() içinde (değişmedi)");
  for (const d of ["ofis.js", "havuzcu.js", "panel.js", "panel-menu.js", "gorunum.js", "tv.js"]) {
    check(!/v6Yonetim|v6Guvenlik|v6Sistem/.test(oku(js, d)), d + ": YD7 dosyalarını çağırmaz");
  }

  const raporIc = yeni("div", "panel-rapor");
  const raporKart = yeni("section", "kart rapor-kart");
  raporKart.append(yeni("tbody", "", "rapor-tablo"));
  const kayitlar = sayfa("kayitlar", raporKart);
  const rapor = sayfa("rapor", raporIc);
  const ayarForm = yeni("form", "kart", "ayar-form");
  const ayarlar = sayfa("ayarlar", ayarForm, yeni("section", "kart", "kasa-ayar-kart"), yeni("section", "kart", "kantar-ayar-kart"), yeni("section", "kart", "bakim-ayar-kart"), yeni("section", "kart", "sms-ayar-kart"));
  const anahtarKart = yeni("section", "kart", "anahtar-kart");
  anahtarKart.append(yeni("div", "", "anahtar-icerik"));
  const anahtar = sayfa("anahtar", anahtarKart);
  const kk = yeni("section", "kart", "kullanici-kart");
  const liste = yeni("div", "", "kullanici-liste");
  kk.append(yeni("h2", "", "", "Kullanıcılar"), liste, yeni("form", "", "kullanici-form"));
  const kullanicilar = sayfa("kullanicilar", kk);
  const kullanim = sayfa("kullanim", yeni("section", "kart"));
  const bakimIc = yeni("div", "panel-bakim");
  const bakim = sayfa("bakim", bakimIc);
  const kasaIc = yeni("div", "panel-kasa");
  const kasa = sayfa("kasa", kasaIc);
  const kaplar = new Map(Object.entries({ kayitlar, rapor, ayarlar, anahtar, kullanicilar, kullanim, bakim, kasa }));

  const Y = await yukle("v6Yonetim.js");
  // Kurulmadan çağrılar hiçbir şey yapmaz.
  Y.v6YonetimSayfa("kullanim");
  Y.v6YonetimVerisi({ ayar: {} }, "tamam");
  check(ayarlar.children.length === 5 && !html.dataset.v6Hata, "kurulmadan: hiçbir şey eklenmez");

  html.classList.add("yeni-panel", "v6");
  Y.v6YonetimKur(kaplar);
  await bekle();
  esit(gecmis, ["#rapor"], "#kayitlar yer imi → #rapor (replaceState)");
  check(raporKart.parentElement === rapor && raporKart.classList.contains("v6-kayitlar-kart"), "Kayıtlar kartı (id'ler aynı) Raporlar sayfasına alındı");
  check(document.getElementById("rapor-tablo") !== null, "rapor-tablo id'si yerinde (ofis.js çizer)");
  check(typeof pencere.hashchange === "function", "hashchange dinleyicisi kuruldu");
  adres.hash = "#kasa";
  pencere.hashchange();
  esit(gecmis.length, 1, "öteki adreslerde yönlendirme yok");
  adres.hash = "#kayitlar";
  pencere.hashchange();
  esit(gecmis, ["#rapor", "#rapor"], "hashchange ile #kayitlar → #rapor");

  esit(v6Cocuklar(ayarlar), ["v6-ayar-sol", "v6-ayar-sag"], "ayarlar: iki sütun");
  const sol = document.getElementById("v6-ayar-sol");
  const sag = document.getElementById("v6-ayar-sag");
  esit(sol.children.map((c) => c.id), ["ayar-form", "kasa-ayar-kart", "kantar-ayar-kart", "bakim-ayar-kart"], "ayarlar: sol sütun (mevcut kartlar, aynı düğümler)");
  esit(sag.children.map((c) => c.id), ["v6-moduller", "sms-ayar-kart"], "ayarlar: sağ sütun");
  check(ayarForm.children[0].tagName === "H3" && ayarForm.children[0].dataset.v6 === "1", "ayarlar: forma yalnız v6 başlığı eklendi");
  check(document.getElementById("v6-yd4") === null, "ayarlar: YD4 iç kod kartı kaldırıldı (C2)");
  // yetki.js #yetki-kart'ı formun ardına koyar → sağ sütuna alınır.
  ayarForm.after(yeni("section", "kart yetki-kart", "yetki-kart"));
  await bekle();
  await bekle();
  esit(sag.children.map((c) => c.id), ["v6-moduller", "yetki-kart", "sms-ayar-kart"], "ayarlar: yetki kartı sağ sütunda, modüllerin altında");
  check(document.getElementById("yetki-kart").parentElement === sag, "ayarlar: yetki kartı sağa taşındı");

  esit(v6Cocuklar(anahtar), ["v6-anahtar-durum", "v6-anahtar-yenileme", "v6-anahtar-cihazlar"], "anahtar: üç v6 kartı");
  check(anahtarKart.parentElement === anahtar && anahtarKart.children.length === 1, "anahtar: mevcut kart yerinde, içine dokunulmadı");

  liste.append(kullaniciSatiri("bilal", "patron", false, false), kullaniciSatiri("ortahan.ofis", "ofis", true, true), kullaniciSatiri("ortahan.havuz", "havuzcu", false, true));
  await bekle();
  const rozetler = liste.children.map((s) => s.querySelector(".v6-rozetler").children.map((r) => r.textContent));
  esit(rozetler, [["Patron", "Korumalı hesap (yalnız patron yönetir)"], ["Ofis", "Bu oturum (sen)"], ["Havuzcu"]], "kullanıcılar: rozetler satırdaki bilgiden");
  check(!liste.tumu().some((o) => /Pasif|Aktif/.test(o.metin)), "kullanıcılar: Pasife al / Aktif rozeti yok");
  check(document.getElementById("v6-kullanici-hatirlatma").parentElement === kk, "kullanıcılar: güvenlik hatırlatması kartta");
  check(document.getElementById("v6-yetki-matrisi").parentElement === kullanicilar, "kullanıcılar: matris sayfada");

  check(bakimIc.classList.contains("v6-bakim") === false, "bakım: boş kap işlenmez");
  bakimIc.append(yeni("div", "panel-ozet-kartlar"));
  await bekle();
  check(bakimIc.classList.contains("v6-bakim"), "bakım: çizilince kaba sınıf");
  check(v6Cocuklar(bakimIc).length === 0, "bakım: yeni öğe eklenmez (yalnız CSS)");

  esit(v6Cocuklar(kullanim), ["v6-sistem-kartlar", "v6-sistem-izgara"], "sistem: kartlar ve ızgara");

  // Kasa: "Masraflar" süzgeci basılıyken dönemlik döküm bağlantısı (kasaDefteri.js çizimi taklit edilir).
  const kasaCiz = (secili) => {
    kasaIc.textContent = "";
    const kartK = yeni("section", "kart panel-kasa-hareket");
    const bas = yeni("div", "panel-kasa-kart-bas");
    const suz = yeni("div", "panel-ekstre-suz panel-kasa-suz");
    for (const f of ["hepsi", "girisler", "masraflar", "nakit", "banka"]) {
      const b = yeni("button", "", "", f);
      b.dataset.filtre = f;
      b.setAttribute("aria-pressed", f === secili ? "true" : "false");
      suz.append(b);
    }
    bas.append(yeni("h3", "panel-kasa-baslik", "", "Bugünkü kasa hareketleri"), suz);
    kartK.append(bas);
    kasaIc.append(yeni("div", "panel-kasa-arac"), kartK);
  };
  kasaCiz("hepsi");
  await bekle();
  check(document.getElementById("v6-masraf-dokum") === null, "kasa: Hepsi süzgecinde döküm bağlantısı yok");
  kasaCiz("masraflar");
  await bekle();
  const dokum = document.getElementById("v6-masraf-dokum");
  check(dokum !== null && dokum.textContent === "Dönemlik masraf dökümü →" && dokum.href === "#masraflar", "kasa: Masraflar süzgecinde 'Dönemlik masraf dökümü →' (#masraflar)");
  check(dokum.parentElement.classList.contains("panel-kasa-kart-bas") && dokum.parentElement.children.indexOf(dokum) === 2, "kasa: bağlantı süzgeç çubuğunun ardında (kabın doğrudan altında değil)");
  esit(v6Cocuklar(kasaIc), [], "kasa: kabın doğrudan altına v6 öğesi eklenmez (v6Para temizliğiyle çakışmaz)");
  P_YD6 = await yukle("v6Para.js");
  P_YD6.v6ParaKur(new Map([["kasa", kasa]]));
  kasaCiz("masraflar");
  await bekle();
  await bekle();
  check(document.querySelectorAll("#v6-masraf-dokum").length === 1, "kasa: v6Para kasa işleyicisiyle birlikte tek bağlantı");
  kasaCiz("banka");
  await bekle();
  check(document.getElementById("v6-masraf-dokum") === null, "kasa: başka süzgeçte bağlantı kalkar");

  // Menü: Kayıtlar ve Masraflar gizli, Kullanım yeni adla; Masraflar sayfasında Kasa seçili.
  const nav = yeni("nav", "", "panel-nav");
  const liste2 = yeni("ul", "panel-liste");
  for (const id of ["kasa", "masraflar", "gunsonu", "rapor", "kayitlar", "kullanim"]) {
    const li = yeni("li");
    const a = yeni("a", "panel-oge");
    a.dataset.oge = id;
    a.append(yeni("span", "panel-oge-ad", "", id === "kullanim" ? "Kullanım" : id));
    li.append(a);
    liste2.append(li);
  }
  nav.append(liste2);
  govde.append(nav);
  html.dataset.sayfa = "masraflar";
  Y.v6YonetimSayfa("masraflar");
  const ogeLi = (id) => liste2.children.find((li) => li.children[0].dataset.oge === id);
  esit(["kasa", "masraflar", "gunsonu", "rapor", "kayitlar", "kullanim"].map((id) => ogeLi(id).classList.contains("v6-menu-gizli")), [false, true, false, false, true, false], "menü: yalnız Masraflar ve Kayıtlar gizli");
  esit(ogeLi("kasa").children[0].getAttribute("aria-current"), "page", "menü: Masraflar sayfasında Kasa seçili");
  esit(ogeLi("kullanim").children[0].textContent, "Sistem & Kullanım", "menü: Sistem & Kullanım adı");
  ogeLi("kasa").children[0].setAttribute("aria-current", null);
  html.dataset.sayfa = "rapor";
  Y.v6YonetimSayfa("rapor");
  esit(ogeLi("kasa").children[0].getAttribute("aria-current"), null, "menü: başka sayfada Kasa'ya dokunulmaz");

  Y.v6YonetimVerisi({ ayar: { anahtar_izi: "abcdEFGH123", kasa_acik: 1, bakim_acik: 0 }, isabet: { n: 18, ort_mutlak_dk: 88, ort_isaretli_dk: 82 }, yetki: { goc: true, yonetim_patron: 1, ben_patron: false } }, "tamam");
  const bant = document.getElementById("v6-anahtar-durum").querySelector(".v6-anahtar-bant");
  check(bant.classList.contains("tamam") && bant.textContent.includes("İsim kilidi"), "anahtar: durum bandı");
  check(document.getElementById("v6-anahtar-durum").querySelector(".v6-iz") === null, "anahtar: ofis rolünde parmak izi gizli");
  Y.v6YonetimVerisi({ ayar: { anahtar_izi: "abcdEFGH123", kasa_acik: 1, bakim_acik: 0 }, isabet: { n: 18, ort_mutlak_dk: 88, ort_isaretli_dk: 82 }, yetki: { goc: true, yonetim_patron: 1, ben_patron: true } }, "tamam");
  esit(document.getElementById("v6-anahtar-durum").querySelector(".v6-iz").textContent, "abcd EFGH 123", "anahtar: patronda kapalı Ayrıntı içinde parmak izi");
  check(document.getElementById("v6-anahtar-durum").querySelector(".v6-anahtar-ayrinti").open === false, "anahtar: patronda Ayrıntı kapalı başlar");
  esit(document.getElementById("v6-anahtar-cihazlar").querySelector(".v6-cihaz .v6-durum").textContent, "Yüklü", "anahtar: bu bilgisayar yüklü");
  check(document.getElementById("v6-anahtar-cihazlar").textContent.includes("—"), "anahtar: öteki cihazlar —");
  const moduller = document.getElementById("v6-moduller").querySelectorAll(".v6-modul");
  esit(moduller.map((m) => m.querySelector(".v6-durum").textContent), ["Açık", "Kapalı", "Kapalı", "Kapalı"], "ayarlar: modül durumları /gun ayarından");
  const ofisSutun = document.getElementById("v6-yetki-matrisi").querySelectorAll(".v6-matris-rol")[1];
  check(ofisSutun.textContent.includes("yalnız patronda"), "kullanıcılar: matris yönetim_patron = 1'i yansıtır");
  check(document.getElementById("v6-sistem-isabet-kart").textContent.includes("±88 dk sapma"), "sistem: tahmin isabeti /gun'dan");
  check(!document.getElementById("v6-sistem-isabet-kart").textContent.includes("YD4 ile gelecek"), "sistem: YD4 iç kodu yok (C2)");
  check(document.getElementById("v6-sistem-saklama-kart").textContent.includes("Onaylı üretici telefonu"), "sistem: saklama listesinde üretici telefonu");
  esit(v6Cocuklar(kullanim), ["v6-sistem-kartlar", "v6-sistem-izgara"], "sistem: veri gelince kartlar çoğalmaz");

  html.dataset.sayfa = "kullanim";
  const baslik = yeni("h1", "", "panel-baslik", "Kullanım");
  govde.append(baslik);
  Y.v6YonetimSayfa("kullanim");
  esit(baslik.textContent, "Sistem & Kullanım", "sistem: sayfa başlığı v6 adıyla");
  Y.v6YonetimSayfa("ayarlar");
  esit(baslik.textContent, "Sistem & Kullanım", "başka sayfada başlığa dokunulmaz (panel.js yazar)");
  check(!html.dataset.v6Hata, "v6 hatası yok (" + html.dataset.v6Hata + ")");

  // Raporlar → Kayıtlar sekmesi (gerçek v6Rapor.js).
  const RP = await yukle("v6Rapor.js");
  RP.v6KayitlarAc();
  const P = await yukle("v6Para.js");
  P.v6ParaKur(new Map([["rapor", rapor]]));
  const arac = yeni("section", "panel-rapor-arac");
  raporIc.append(arac, yeni("section", "kart panel-rapor-bolum"));
  await bekle();
  const cubuk = document.getElementById("v6-rapor-sekmeler");
  check(cubuk !== null, "rapor: sekme çubuğu");
  const kb = cubuk.children.find((b) => b.dataset.sekme === "kayitlar");
  check(kb && kb.textContent === "Kayıtlar", "rapor: Kayıtlar sekmesi eklendi");
  check(rapor.classList.contains("v6-kayitlar-acik") && raporIc.classList.contains("v6-sekme-kayitlar"), "rapor: yer iminden gelince Kayıtlar seçili");
  esit(kb.getAttribute("aria-pressed"), "true", "rapor: Kayıtlar düğmesi basılı");
  cubuk.children.find((b) => b.dataset.sekme === "gider").tikla();
  check(!rapor.classList.contains("v6-kayitlar-acik") && !raporIc.classList.contains("v6-sekme-kayitlar") && raporIc.classList.contains("v6-sekme-gider"), "rapor: başka sekme seçilince Kayıtlar kapanır");
  kb.tikla();
  check(rapor.classList.contains("v6-kayitlar-acik"), "rapor: Kayıtlar sekmesine tıklanınca açılır");
}

// ---------------------------------------------------------------- 3) Eski görünüm, CSS, CSP ve yasaklar
{
  const menu = M.MENU.map((o) => o.id + ":" + o.ad).join(",");
  check(menu.includes("kayitlar:Kayıtlar") && menu.includes("kullanim:Kullanım") && menu.includes("masraflar:Masraflar"), "MENU dizisi değişmedi (eski adlar ve öğeler)");
  check(M.KOSULLU_SAYFALAR.masraflar === "kasa_defteri", "#masraflar sayfası aynı koşulla çalışır");
  const v6y = oku(js, "v6Yonetim.js");
  check(!/kasaDefteri/.test(v6y.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), "v6Yonetim.js kasaDefteri.js'i içe aktarmaz / çağırmaz");
  for (const s of ["kayitlar", "masraflar", "kullanim", "rapor", "kasa"]) {
    check(M.SAYFALAR.includes(s), "SAYFALAR'da " + s + " (eski adres çalışır)");
  }
  const ofisHtml = oku(yag, "ofis.html");
  check(ofisHtml.split('<link rel="stylesheet" href="/yaghane/v6-yonetim.css">').length === 2, "ofis.html: v6-yonetim.css bir kez");
  for (const p of ['<h2>Kayıtlar</h2>', 'id="rapor-tablo"', 'id="ayar-form"', 'id="anahtar-kart"', 'id="kullanici-kart"', 'id="kullanici-form"', '<h2>Kullanım</h2>', 'id="isabet"']) {
    check(ofisHtml.includes(p), "ofis.html: eski görünüm öğesi yerinde: " + p);
  }
  const havuzcu = oku(yag, "havuzcu.html");
  check(!havuzcu.includes("v6-yonetim") && !havuzcu.includes("v6.css"), "havuzcu.html: v6 yüklenmez");
  const css = oku(yag, "v6-yonetim.css");
  const kurallar = css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((x) => x.trim()).filter(Boolean);
  let kapsamDisi = 0;
  for (const k of kurallar) {
    const secici = k.split("{").slice(-2, -1)[0] || "";
    for (const s of secici.split(",").map((x) => x.replace(/@media[^{]*/, "").trim()).filter(Boolean)) {
      if (!s.startsWith("html.yeni-panel.v6 ")) {
        kapsamDisi++;
        console.log("kapsam dışı seçici: " + s);
      }
    }
  }
  check(kapsamDisi === 0, "CSS: her kural html.yeni-panel.v6 ile başlar");
  check(!/!important/.test(css) && !css.includes("@media print"), "CSS: !important ve yazdırma kuralı yok");
  check(css.includes("html.yeni-panel.v6 .panel-sayfa[hidden] { display: none; }"), "CSS: display verilen sayfa kabı hidden iken gizli kalır");
  check(css.indexOf(".panel-sayfa[hidden]") < css.indexOf(".v6-ayarlar {"), "CSS: hidden kuralı sayfa kabı kurallarından önce ve daha özgül");
  const sw = oku(yag, "sw.js");
  check(/const SURUM = "zs-\d+";/.test(sw), "sw.js SURUM zs-NN (YD7)");
  for (const d of ["v6YonetimHesap.js", "v6Yonetim.js", "v6Guvenlik.js", "v6Sistem.js"]) {
    const k = oku(js, d);
    check(sw.includes('"/yaghane/js/' + d + '",'), "sw.js önbellek listesinde " + d);
    check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|outerHTML/.test(k), d + ": satır içi stil ve HTML yok (CSP)");
    check(!/fetch\(|\bapi\(|XMLHttpRequest|sendBeacon|kasaYaz|paraBeklet|localStorage|sessionStorage/.test(k), d + ": istek, kasa yazımı, depolama yok");
    check(!/kayitSifrele|kayitCoz|anahtariKaydet|parolaKaydet|yeniSir|op_id|islemKimligi|\.submit\(|requestSubmit|cloneNode|\.click\(\)/.test(k), d + ": şifreleme, anahtar akışı, para, gönderim, kopya yok");
    check(!/\.value\s*=[^=]/.test(k) && !/el\("(form|input|select|textarea)"/.test(k), d + ": form/input oluşturmaz, değer yazmaz");
    check(!/\.zkey|Pasife al|Kurtarma kartı|DELETE|"PUT"|"POST"/.test(k), d + ": .zkey, Pasife al, kurtarma kartı, yazan istek yok");
    check(!/console\./.test(k), d + ": konsola yazmaz");
  }
  check(oku(yag, "sw.js").includes('"/yaghane/v6-yonetim.css",'), "sw.js önbellek listesinde v6-yonetim.css");
  // "(deneme)" ifadeleri bu işte kaldırılmadı (ayrı karar).
  for (const [d, metin] of [["sms.js", "Otomatik SMS bildirimleri (deneme)"], ["kantarPanel.js", "Kantar tartımı (deneme)"], ["bakim.js", "Makine ve bakım (deneme)"], ["kasa.js", "Kasa ve cari (deneme)"]]) {
    check(oku(js, d).includes(metin), "'(deneme)' yerinde: " + metin);
  }
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD7 v6 yönetim (web)");
process.exit(bad ? 1 : 0);
