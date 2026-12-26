import { api, el } from "./ortak.js";
import { kurusOku, tutarYaz } from "./cari.js";

export function tus(ad,bas) {
  const b = el("button","",ad);
  b.type = "button";
  b.onclick = bas;
  return b;
}

export function kapAdi(t) {
  return t.ad + " " + String(t.litre).replace(".",",") + " lt";
}

export function simge(t) {
  const kutu = el("span","kap-simge",t.litre+" lt");
  if (t.foto_surum) {
    const img = el("img");
    img.alt = "";
    img.width = 42;
    img.height = 42;
    img.onload = ()=>kutu.replaceChildren(img);
    img.src = "/api/yaghane/bidon?foto="+t.id+"&v="+t.foto_surum;
  }
  return kutu;
}

async function yaz(v) {
  const r = await api("/api/yaghane/bidon","POST",{...v,op_id:crypto.randomUUID()}).catch(()=>null);
  if (!r) throw Error("Bağlantı kurulamadı. Listeyi kontrol edip yeniden deneyin.");
  if (r.status!==200) throw Error(r.body?.mesaj || "Kap kaydedilemedi.");
  return r.body.id;
}

export function kapKart(liste,kisitli,yenile) {
  const kart = el("section","kap-kart");
  const hata = el("p","uyari");
  hata.setAttribute("role","alert");
  const alan = el("div");
  kart.append(el("h2","","Bidon ve kaplar"),alan,hata);
  async function kaydet(v,foto) {
    if (kart.hasAttribute("aria-busy")) return;
    kart.setAttribute("aria-busy","true");
    let uyari = "";
    try {
      const id = await yaz(v);
      if (foto !== undefined) {
        await yaz({id,foto}).catch(()=>{ uyari = "Kap kaydedildi, fotoğraf yüklenemedi. Düzenle ile yeniden ekleyin."; });
      }
      alan.replaceChildren();
      await yenile();
      if (uyari) {
        window.alert(uyari);
      }
    } catch (e) {
      hata.textContent = e.message;
    } finally {
      kart.removeAttribute("aria-busy");
    }
  }
  function duzenle(t={}) {
    const f = el("div","kap-editor");
    alan.replaceChildren(f);
    hata.textContent = "";
    function gir(etiket,deger,mod) {
      const l = el("label","",etiket);
      const g = el("input");
      g.value = deger ?? "";
      g.inputMode = mod;
      l.append(g);
      f.append(l);
      return g;
    }
    const ad = gir("Ad",t.ad,"text");
    ad.maxLength = 40;
    const lt = gir("Kaç litre alır?",t.litre,"decimal");
    lt.disabled = Boolean(t.kullanildi || (t.eski_tur && t.eski_tur!=="BIDON_YESIL"));
    const sec = el("div","kap-litreler");
    for (const n of [5,10,16,20,30,50,55]) {
      sec.append(tus(n+" lt",()=>{ lt.value = n; }));
    }
    f.append(lt.disabled ? el("p","not","Litre farklıysa yeni bidon oluştur.") : sec);
    sec.classList.add("dugmeler");
    const fiyat = gir("Fiyat (TL) · Boşsa yalnız müşteri getirir",t.fiyat_kurus==null?"":tutarYaz(t.fiyat_kurus),"decimal");
    const esik = gir("Stok uyarı sınırı",t.esik??0,"numeric");
    const foto = fotoAlan(f,t);
    const alt = el("div","dugmeler");
    const kaydetB = tus("Kaydet",()=>{
      if (foto.bekle) return;
      const fiyat_kurus = fiyat.value.trim()?kurusOku(fiyat.value):null;
      if (fiyat.value.trim() && fiyat_kurus===null) {
        hata.textContent = "Fiyatı kontrol edin.";
        return;
      }
      kaydet({id:t.id,ad:ad.value,litre:Number(lt.value.replace(",",".")),fiyat_kurus,esik:Number(esik.value)},foto.veri);
    });
    kaydetB.className = "ana";
    alt.append(kaydetB,tus("Vazgeç",()=>alan.replaceChildren()));
    f.append(alt);
    ad.focus();
  }
  if (!kisitli) {
    const yeniB = tus("+ Yeni bidon oluştur",()=>duzenle());
    yeniB.className = "ana";
    kart.append(yeniB);
  }
  for (const t of liste) {
    const sat = el("div","kap-sat"+(t.aktif?"":" kapali"));
    const fiyat = t.fiyat_kurus==null?"Yalnız müşteri getirir":(t.fiyat_kurus/100).toLocaleString("tr-TR")+" TL";
    const bilgi = el("div","kap-sat-ad");
    bilgi.append(el("strong","",kapAdi(t)),el("span","",t.aktif?fiyat:"Satışa kapalı"));
    sat.append(simge(t),bilgi);
    if (!kisitli) {
      const dugmeler = el("div","kap-sat-dugmeler");
      sat.append(dugmeler);
      dugmeler.append(tus("Düzenle",()=>duzenle(t)),tus(t.aktif?"Satışa kapat":"Satışa aç",()=>kaydet({id:t.id,aktif:1-t.aktif})));
      if (!t.kullanildi && !t.eski_tur) {
        const sil = tus("Sil", () => {
          if (confirm(kapAdi(t)+" silinsin mi?")) kaydet({id:t.id,sil:true});
        });
        sil.className = "tehlike uzak";
        dugmeler.append(sil);
      }
    }
    kart.append(sat);
  }
  return kart;
}

function fotoAlan(f,t) {
  const sonuc = {};
  const g = el("input");
  g.type = "file";
  g.accept = "image/*";
  const c = el("canvas");
  c.hidden = true;
  const not = el("p","not","Yalnız bidonun fotoğrafını ekleyin; kişi görünmesin.");
  f.append(not,g,c);
  if (t.foto_surum) {
    f.append(tus("Fotoğrafı kaldır",()=>{
      sonuc.veri = null;
      c.hidden = true;
      g.value = "";
      not.textContent = "Kaydedince fotoğraf kaldırılacak.";
    }));
  }
  g.onchange = async()=>{
    if (!g.files.length) return;
    sonuc.bekle = true;
    g.disabled = true;
    try {
      const resim = await createImageBitmap(g.files[0]);
      const oran = Math.min(1,320/Math.max(resim.width,resim.height));
      c.width = Math.max(1,Math.round(resim.width*oran));
      c.height = Math.max(1,Math.round(resim.height*oran));
      c.getContext("2d").drawImage(resim,0,0,c.width,c.height);
      resim.close();
      for (const kalite of [.86,.7,.5,.3]) {
        const dosya = await new Promise(ok=>c.toBlob(ok,"image/jpeg",kalite));
        if (!dosya || dosya.size>61440) continue;
        const bayt = new Uint8Array(await dosya.arrayBuffer());
        sonuc.veri = btoa(String.fromCharCode(...bayt));
        c.hidden = false;
        return;
      }
      throw Error();
    } catch {
      delete sonuc.veri;
      c.hidden = true;
      not.textContent = "Fotoğraf hazırlanamadı. Fotoğrafsız kaydedebilirsiniz.";
    } finally {
      sonuc.bekle = false;
      g.disabled = false;
    }
  };
  return sonuc;
}

export function getirilen(liste,secim) {
  const bidonlar = [];
  let adet = 0;
  let toplamLt = 0;
  for (const t of liste) {
    const n = secim[t.id] || 0;
    if (!n) continue;
    bidonlar.push({tur_id:t.id,adet:n});
    adet += n;
    toplamLt += n*t.litre;
  }
  const ozet = adet ? adet+" bidon · "+toplamLt.toLocaleString("tr-TR")+" lt" : "";
  return {bidonlar,adet,toplamLt,lt:adet?toplamLt/adet:null,ozet};
}

export function secici(liste,secim,degis) {
  const kutu = el("section","bidon-sec");
  const sat = el("div","kap-izgara");
  const bilgi = el("strong");
  const ust = el("div","bidon-sec-ust");
  ust.append(el("span","","Müşteri bidon getirdi mi? (isteğe bağlı)"),bilgi);
  kutu.append(ust,sat);
  bilgi.textContent = getirilen(liste,secim).ozet;
  for (const t of liste.filter(x=>x.aktif || secim[x.id])) {
    const adet = el("strong","",String(secim[t.id]||0));
    function ekle(n) {
      if (n>0 && getirilen(liste,secim).adet>=200) return;
      secim[t.id] = Math.max(0,(secim[t.id]||0)+n);
      adet.textContent = secim[t.id];
      grup.classList.toggle("secili",secim[t.id]>0);
      const g = getirilen(liste,secim);
      bilgi.textContent = g.ozet;
      degis(g);
    }
    const b = tus("",()=>ekle(1));
    b.className = "kap-ad";
    b.append(simge(t),el("span","",kapAdi(t)));
    const eksi = tus("−",()=>ekle(-1));
    eksi.setAttribute("aria-label",kapAdi(t)+" azalt");
    const arti = tus("+",()=>ekle(1));
    arti.setAttribute("aria-label",kapAdi(t)+" artır");
    const grup = el("div","kap-grup"+(secim[t.id]?" secili":""));
    grup.append(b,eksi,adet,arti);
    sat.append(grup);
  }
  return kutu;
}

let yeni = {};
export function yeniKap(liste,sifirla=false) {
  const form = document.getElementById("yeni-form");
  if (!form) return;
  const hedef = document.getElementById("v6-yeni-onizleme") || document.getElementById("y-hata");
  const eski = form.querySelector(".bidon-sec");
  if (!liste || sifirla) yeni = {};
  const anahtar = JSON.stringify(liste);
  if (eski && !sifirla && eski.dataset.liste===anahtar && eski.nextElementSibling===hedef) return;
  eski?.remove();
  document.getElementById("kap-ozet")?.remove();
  if (!liste || !hedef) return;
  const ozet = el("p","not",getirilen(liste,yeni).ozet);
  ozet.id = "kap-ozet";
  if (hedef.tagName==="DETAILS") hedef.append(ozet);
  const k = secici(liste,yeni,g=>{ ozet.textContent = g.ozet; });
  k.dataset.liste = anahtar;
  hedef.before(k);
}

export function yeniBilgi(liste,v) {
  if (!liste) return "";
  const g = getirilen(liste,yeni);
  if (g.adet) {
    v.bidonlar = g.bidonlar;
    v.bidon_adet = g.adet;
    v.bidon_lt = g.lt;
  }
  return g.ozet;
}

export function kapDuzelt(s,liste,yenile) {
  const d = el("details");
  const secim = Object.fromEntries((s.bidonlar||[]).map(b=>[b.tur_id,b.getirilen]));
  d.append(el("summary","","Getirilen bidon · "+getirilen(liste,secim).ozet),secici(liste,secim,()=>{}));
  d.append(tus("Bidonları kaydet",async()=>{
    try {
      await yaz({sira_id:s.id,bidonlar:getirilen(liste,secim).bidonlar});
      await yenile();
    } catch (e) {
      alert(e.message);
    }
  }));
  return d;
}
