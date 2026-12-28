// YD43 uçtan uca: dünden kalan para doluyken ve imleç boş kutudayken Kasa kendiliğinden yenilenir; sütunlar örtülmez; SMS düğmesi erken çıkmaz.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd43.mjs
import { createRequire } from "node:module";
const R=new URL("../../",import.meta.url).pathname;
const { baslat } = await import(R+"tests/sira_e2e/sunucu.mjs");
const chromium = createRequire(import.meta.url)(process.env.PLAYWRIGHT_YOLU).chromium;
const E=(process.env.EKRAN_KLASOR||"/tmp/sira-ekran")+"/";let n=0,bad=0;const check=(o,m)=>{n++;if(!o){bad++;console.log("FAIL "+m)}};const jsHata=[];
const { sunucu, db } = await baslat(0,{gocler:["goc-sms.sql","goc-istasyon.sql","goc-yetki.sql","goc-stok.sql","goc-destek.sql","goc-cihaz.sql","goc-kabul.sql","goc-arac.sql","goc-iz.sql","goc-dolum.sql","goc-dolum-2.sql","goc-duzeltme-sebep.sql","goc-durakla-2.sql","goc-kasa-acilis.sql","goc-stok-2.sql","goc-hak-tank.sql","goc-iz-para.sql","goc-destek-talep.sql","goc-sorgu-yuku.sql","goc-yedek-sahip.sql","goc-ad-gizli.sql","goc-iz-2.sql"]});
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
const S="http://localhost:"+sunucu.address().port;
const b=await chromium.launch({executablePath:process.env.CHROME_YOLU||"/usr/bin/google-chrome",args:["--no-sandbox"]});
const ctx=await b.newContext({viewport:{width:1366,height:768},locale:"tr-TR",timezoneId:"Europe/Istanbul"});
const p=await ctx.newPage(); p.setDefaultTimeout(15000);
p.on("pageerror",e=>jsHata.push(e.message));
p.on("console",m=>{if(m.type()==="error")console.log("KONSOL",m.text().slice(0,160))});
const sihirbaz=()=>p.evaluate(()=>{const k=document.getElementById("ilk-kurulum-sihirbazi");if(k)k.remove();});
async function don(hash){await p.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#"+hash);await p.reload();await p.waitForTimeout(2500);await sihirbaz();}
let i=0;
const cek=async(ad,s=p)=>{await s.waitForTimeout(1500);await s.screenshot({path:E+ad+".png",fullPage:true});};
try{
await p.goto(S+"/yaghane/");await p.fill("#ad","ofis1");await p.fill("#sifre","ofis-sifresi-1");await p.click("#gir");
await p.waitForURL("**/ofis.html");
await p.goto(S + "/yaghane/ofis.html?saha=0#anahtar");
await p.waitForSelector("#anahtar-icerik button");
await p.waitForTimeout(600);
await sihirbaz();
await p.click("#anahtar-icerik button");await p.waitForFunction(()=>localStorage.getItem("zs_anahtar_ornekyaghane"));
const ay=await ctx.request.put(S+"/api/yaghane/ayar",{data:{kasa_acik:1,kantar_acik:1,ucret_kg:5,hak_orani:8,kapasite_kg_saat:1500,yag_birimi:"litre"},headers:{Origin:S}});
console.log("ayar",ay.status(),(await ay.text()).slice(0,150));
await don("ozet");await cek("0-bos-gun");
const ekleEski=async(ad,kg,kasa)=>{
 await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");
 await p.fill("#y-ad",ad);await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));await p.click("#yeni-form button[type=submit]");
 await p.waitForSelector("#qr-panel:not(.gizli) canvas");const kod=((await p.textContent("#qr-kod")).match(/Kod (\d+)/)||[])[1];
 await p.click("#qr-kapat");await p.click("#yeni-vazgec");return kod;};
const bitirEski=async(kod,yag)=>{
 await p.click('#panel-nav a[href="#sira"]');
 const s=p.locator("#tablo tr").filter({hasText:kod});await s.locator("button",{hasText:"Başlat"}).click();
 if(yag===null)return;
 const bt=s.locator("button",{hasText:/^Sıkımı bitir$/});await bt.waitFor();await p.waitForTimeout(400);await bt.click();
 await p.click('#panel-nav a[href="#teslim"]');const t=p.locator("#biten-tablo tr").filter({hasText:kod});
 await t.locator("button",{hasText:"Yağ yaz"}).waitFor();
 if(!yag)return;
 await t.locator("button",{hasText:"Yağ yaz"}).click();await t.locator("input").first().fill(String(yag));await t.locator("button[type=submit]").click();await t.locator("button",{hasText:"Teslim et"}).waitFor();};
const teslim=async(kod,nakit,ver)=>{
 await p.click('#panel-nav a[href="#teslim"]');
 await p.locator("#biten-tablo tr").filter({hasText:kod}).locator("button",{hasText:"Teslim et"}).click();
 await p.waitForSelector("#teslim-et-yazdir");await p.waitForTimeout(500);
 if((await p.getAttribute("#teslim-uretici-degistir","aria-expanded"))!=="true")await p.click("#teslim-uretici-degistir");
 await p.click("#teslim-yeni-uretici");await p.fill("#teslim-yeni-koy","Yukarıköy");await p.click(".panel-uretici-secici form button[type=submit]");await p.waitForSelector(".panel-uretici-secili:not(.bos)");
 await p.fill("#teslim-nakit",String(nakit));await p.fill("#teslim-veresiye",String(ver));await p.waitForTimeout(400);
 if(await p.isDisabled("#teslim-et-yazdir")){console.log("PASIF",(await p.textContent(".panel-hesap")).slice(0,300));await cek("hata-teslim");}
 await p.click("#teslim-et-yazdir");await p.waitForFunction(()=>location.hash==="#teslim");};
const masraf=async(tl,n)=>{await p.click("#ust-masraf-gir");await p.waitForSelector("#kasa-masraf-tutar");await p.fill("#kasa-masraf-tutar",String(tl));await p.fill("#kasa-masraf-not",n);await p.locator(".panel-hizli-masraf").getByRole("button",{name:"Mazot"}).click();await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(1200);};



await don("sira");
await ctx.request.put(S+"/api/yaghane/ayar",{data:{kasa_acik:1,kantar_acik:1,ucret_kg:5,hak_orani:0,kapasite_kg_saat:5000,yag_birimi:"litre"},headers:{Origin:S}});
const O={headers:{Origin:S}};const api=async(yol,data)=>{const r=await ctx.request.post(S+"/api/yaghane/"+yol,{data,...O});const g=await r.json();if(!r.ok())console.log("API",yol,r.status(),JSON.stringify(g).slice(0,200));return g;};
const tank=await api("depo",{islem:"tank_ekle",tur:"EMANET",ad:"Tank 1",kapasite_lt:5000});if(!tank)console.log("tank yok");
const kodlar=[];for(const [ad,kg] of [["Uzun İsimli Müşteri Şahinoğlu Bir",300],["İki Müşteri",400],["Üç Müşteri",500]])kodlar.push(await ekleEski(ad,kg,10));
// 1) Sütunlar İşlem'in altında kalmaz
await db.prepare("UPDATE sira SET kap='dokme', kasa=0, brut_kg=3850, dara_kg=64, kg=3786").run().catch(e=>console.log(e.message));await db.prepare("UPDATE yaghane SET veri_surum=veri_surum+1").run();
await don("sira");
const genislet=()=>p.evaluate(()=>{for(const td of document.querySelectorAll("#tablo td.tartim-h")){if(td.querySelector(".dny"))continue;const s=document.createElement("small");s.className="dny";s.textContent="tartılan 600 · dara 64 · +1 parça aynı araçta";td.append(document.createElement("br"),s);}for(const i of document.querySelectorAll("#tablo .islemler")){if(i.querySelector(".dny"))continue;const b=document.createElement("button");b.className="kucuk dny";b.textContent="Dara gir";i.append(b);}});
const ortulen=()=>p.evaluate(()=>{const kotu=[];const kut=document.querySelector(".tablo-kutu:has(#tablo)").getBoundingClientRect();for(const tr of document.querySelectorAll("#tablo tr")){const is=tr.querySelector("td.islem-h").getBoundingClientRect();for(const td of tr.querySelectorAll("td:not(.islem-h)")){const r=td.getBoundingClientRect();if(r.width&&r.right>is.left+1)kotu.push(td.className+" "+Math.round(r.right)+">"+Math.round(is.left));}for(const b of tr.querySelectorAll("button")){const r=b.getBoundingClientRect();if(r.width&&r.right>kut.right+1)kotu.push("düğme "+b.textContent);}}return kotu.slice(0,4);});
for(const w of [1366,1280,1100,1024,900,760]){await p.setViewportSize({width:w,height:768});await p.waitForTimeout(400);await genislet();const t=await ortulen();check(!t.length,w+" örtülen sütun yok: "+t);await p.screenshot({path:E+"y43-sira-"+w+".png"});if(!(await p.isVisible("#yogunluk")))continue;await p.click("#yogunluk");await p.waitForTimeout(400);await genislet();const k=await ortulen();check(!k.length,w+" öteki görünüm: "+k);await p.screenshot({path:E+"y43-sira2-"+w+".png"});await p.click("#yogunluk");}
await p.setViewportSize({width:1366,height:768});await db.prepare("UPDATE sira SET kap='kasa', kasa=10, brut_kg=NULL, dara_kg=NULL, kg=300").run().catch(()=>0);await db.prepare("UPDATE yaghane SET veri_surum=veri_surum+1").run();await don("sira");
// 2) Dünden kalan para kayıtlı
const sayfaAc=async h=>{const q=await ctx.newPage();q.setDefaultTimeout(15000);q.on("pageerror",e=>jsHata.push(e.message));await q.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#"+h);await q.waitForTimeout(2500);await q.evaluate(()=>{const k=document.getElementById("ilk-kurulum-sihirbazi");if(k)k.remove();});return q;};
const kasa=await sayfaAc("kasa");
const metin=(q,h)=>q.locator('[data-sayfa="'+h+'"]:visible').first().innerText().catch(()=>q.locator("main").innerText());
const bekle=async(q,h,re,m,ms=35000)=>{const son=Date.now()+ms;let t="";while(Date.now()<son){t=await metin(q,h);if(re.test(t.replace(/\s+/g," ")))break;await q.waitForTimeout(500);}check(re.test(t.replace(/\s+/g," ")),m+": "+t.replace(/\s+/g," ").slice(0,500));};
await kasa.fill("#kasa-acilis-tutar","28300");await kasa.click("#kasa-acilis-kaydet");await kasa.waitForTimeout(1500);await kasa.reload();await kasa.waitForTimeout(2500);
check((await kasa.inputValue("#kasa-acilis-tutar")).startsWith("28"),"dünden kalan kutusu dolu gelir");
await p.bringToFront();await masraf(250,"deneme");
await bekle(kasa,"kasa",/28\.050/,"kutu doluyken masraf kendiliğinden düşer");check(!(await kasa.locator("#kasa-taze-uyari").count()),"uyarı çıkmaz");
await kasa.bringToFront();await kasa.focus("#kasa-masraf-tutar");
await p.bringToFront();await bitirEski(kodlar[0],60);await teslim(kodlar[0],1000,500);
await bekle(kasa,"kasa",/29\.050/,"imleç boş kutudayken teslim düşer");
check((await kasa.evaluate(()=>document.activeElement.id))==="kasa-masraf-tutar","imleç kutusunda kalır: "+await kasa.evaluate(()=>document.activeElement.id));
await bekle(kasa,"kasa",/Cari tahsilat · Uzun/,"ad yazar");
// dünden kalan elle değiştirilirse korunur
await kasa.bringToFront();await kasa.locator("#kasa-acilis-kutu").getByRole("button",{name:"Düzelt"}).click();await kasa.fill("#kasa-acilis-tutar","30000");
await p.bringToFront();await masraf(50,"deneme iki");
await bekle(kasa,"kasa",/toplamlar eski/,"değiştirilen kutu varken uyarı çıkar");
await kasa.click("#kasa-taze-uyari button");await bekle(kasa,"kasa",/29\.000/,"Yenile toplamı getirir");
check((await kasa.inputValue("#kasa-acilis-tutar"))==="30000","yazılan dünden kalan korunur");
// 3) Doğrudan açılan Kasa'da ad; doğrudan açılan Gün sonu'nda emanet
const k2=await sayfaAc("kasa");await bekle(k2,"kasa",/Cari tahsilat · Uzun/,"doğrudan açılan Kasa'da ad",12000);await k2.close();
const g2=await sayfaAc("gunsonu");await bekle(g2,"gunsonu",/emaneti: 0 lt/,"doğrudan açılan Gün sonu'nda emanet",12000);await g2.close();
// 4) Ayarlar: SMS okunmadan düğme yok; personel ve destek yazıları
const a=await ctx.newPage();await a.route("**/api/yaghane/sms",async r=>{await new Promise(c=>setTimeout(c,4000));await r.continue();});
await a.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#ayarlar");await a.waitForTimeout(3000);
check(!(await a.locator("#sms-anahtar").count()),"SMS okunmadan düğme çıkmaz");await a.waitForTimeout(4500);
check((await a.locator("#sms-anahtar").count())===1,"SMS okununca düğme gelir");
const at=await a.locator("main").innerText();check(!at.includes("Personel listesi yükleniyor"),"personel yazısı kalkar");check(!/Destek işlemleri\s+Yükleniyor/.test(at),"destek listesi yüklenir");await a.close();
}catch(e){bad++;console.log("HATA",e.stack.slice(0,800));await p.screenshot({path:E+"y43-hata.png"}).catch(()=>0);}
check(!jsHata.length,"sayfa hatası yok: "+jsHata);
await b.close();sunucu.close();
console.log(bad?"FAIL "+bad+"/"+n:"PASS "+n+"/"+n+" YD43 canlı düzeltme");process.exit(bad?1:0);
