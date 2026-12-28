// YD41 uçtan uca: iki ekran açıkken kasa, gün sonu, depo ve cari tazelenir; düğmeler görünür; Ayarlar erken basılmaz.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd41.mjs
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
// 1) 1366x768 ve 900: her satırın düğmeleri ekranda, iki görünümde de
await db.prepare("UPDATE sira SET kap='dokme', kasa=0, brut_kg=3850, kg=3850 WHERE sira_no=2").run().catch(e=>console.log(e.message));await db.prepare("UPDATE yaghane SET veri_surum=veri_surum+1").run();
const tasma=()=>p.evaluate(()=>{const kotu=[];const w=document.documentElement.clientWidth;for(const b of document.querySelectorAll("#tablo td.islem-h button")){const r=b.getBoundingClientRect();if(!r.width)continue;let sag=w;for(let x=b.parentElement;x;x=x.parentElement){if(getComputedStyle(x).overflowX!=="visible")sag=Math.min(sag,x.getBoundingClientRect().right);}if(r.right>sag+1)kotu.push(b.textContent+" "+Math.round(r.right)+">"+Math.round(sag));}return kotu;});
await don("sira");
// Canlıdaki gibi geniş hücreler
const genislet=()=>p.evaluate(()=>{for(const td of document.querySelectorAll("#tablo tr td:nth-child(4)")){const s=document.createElement("small");s.textContent="tartılan 600 · dara 64 · +1 parça aynı araçta";td.append(document.createElement("br"),s);s.style.whiteSpace="nowrap";}});
for(const w of [1366,1100,900,760]){await p.setViewportSize({width:w,height:768});await p.waitForTimeout(500);await genislet();const t=await tasma();check(!t.length,w+" düğmeler görünür: "+t);await cek("y41-sira-"+w);if(!(await p.isVisible("#yogunluk")))continue;await p.click("#yogunluk");await p.waitForTimeout(400);await genislet();const k=await tasma();check(!k.length,w+" öteki görünüm düğmeler görünür: "+k);await cek("y41-sira2-"+w);await p.click("#yogunluk");}
await p.setViewportSize({width:1366,height:768});
await db.prepare("UPDATE sira SET kap='kasa', kasa=10, brut_kg=NULL, kg=400 WHERE sira_no=2").run().catch(()=>0);await db.prepare("UPDATE yaghane SET veri_surum=veri_surum+1").run();
await don("sira");
// 2) İki ekran
const sayfaAc=async h=>{const q=await ctx.newPage();q.setDefaultTimeout(15000);q.on("pageerror",e=>jsHata.push(e.message));await q.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#"+h);await q.waitForTimeout(2500);await q.evaluate(()=>{const k=document.getElementById("ilk-kurulum-sihirbazi");if(k)k.remove();});return q;};
const kasa=await sayfaAc("kasa"),gs=await sayfaAc("gunsonu"),cari=await sayfaAc("cari"),depo=await sayfaAc("depo");
const metin=(q,h)=>q.locator('[data-sayfa="'+h+'"]:visible').first().innerText().catch(()=>q.locator("main").innerText());
const bekle=async(q,h,re,m,ms=35000)=>{const son=Date.now()+ms;let t="";while(Date.now()<son){t=await metin(q,h);if(re.test(t.replace(/\s+/g," ")))break;await q.waitForTimeout(500);}check(re.test(t.replace(/\s+/g," ")),m+": "+t.replace(/\s+/g," ").slice(0,500));};
await p.bringToFront();
await bitirEski(kodlar[0],60);
await teslim(kodlar[0],1000,500);
await bekle(kasa,"kasa",/1\.000/,"öteki ekrandaki teslim Kasa'ya düşer");
await bekle(gs,"gunsonu",/1\.000/,"Gün sonu tazelenir");
await bekle(cari,"cari",/500/,"Cari tazelenir");
await cek("y41-depo",depo);
// 3) Yarım yazı silinmez
await kasa.bringToFront();await kasa.fill("#kasa-masraf-tutar","77");await kasa.locator("body").click({position:{x:5,y:400}});
await p.bringToFront();await masraf(250,"deneme");
await bekle(kasa,"kasa",/toplamlar eski/,"yarım yazı varken uyarı çıkar");
check((await kasa.inputValue("#kasa-masraf-tutar"))==="77","yarım masraf yazısı durur");
await cek("y41-kasa-uyari",kasa);
await kasa.click("#kasa-taze-uyari button");await bekle(kasa,"kasa",/250/,"Yenile yeni masrafı gösterir");check((await kasa.inputValue("#kasa-masraf-tutar"))==="77","Yenile yarım yazıyı korur");
const kt=(await metin(kasa,"kasa")).replace(/\s+/g," ");check(/Cari tahsilat · Uzun/.test(kt),"Kasa satırında ad yazar: "+kt.slice(300,900));
await bekle(gs,"gunsonu",/250/,"tek başına masraf Gün sonu'na düşer");
// 4) Son anda yazılan kayıt varken gün eksik kapanmaz
await gs.bringToFront();await gs.route("**/api/yaghane/gun",r=>r.abort());
await p.bringToFront();await masraf(40,"son an");
await gs.bringToFront();await gs.fill("#gunsonu-acilis","0");await gs.fill("#gunsonu-sayilan","750");await gs.waitForTimeout(500);
const kapat=gs.locator("#gunsonu-dugmeler button",{hasText:/yazdırmadan/i}).first();
await kapat.click();await gs.waitForTimeout(1500);
check((await gs.locator("#mesajlar").innerText()).includes("başka ekrandan kayıt girilmiş"),"kapanış durur ve söyler: "+(await gs.locator("#mesajlar").innerText()));
check(!(await db.prepare("SELECT COUNT(*) AS n FROM gun_kapanis").first()).n,"gün kapanmadı");
await cek("y41-gunsonu",gs);
await gs.waitForTimeout(800);if(await gs.locator("#gunsonu-acilis").count())await gs.fill("#gunsonu-acilis","0");await gs.fill("#gunsonu-sayilan","710");await gs.locator("#gunsonu-dugmeler button",{hasText:/yazdırmadan/i}).first().click();await gs.waitForTimeout(1500);
check((await db.prepare("SELECT COUNT(*) AS n FROM gun_kapanis").first()).n===1,"ikinci basışta kapanır: "+(await gs.locator("#mesajlar").innerText()));
// 5) Depo: kayıttan hemen sonra ikinci basış yazmaz
await depo.bringToFront();const once=(await db.prepare("SELECT COUNT(*) AS n FROM stok_hareket").first().catch(()=>({n:-1}))).n;
await depo.route("**/api/yaghane/depo**",async r=>{if(r.request().method()==="GET")await new Promise(c=>setTimeout(c,2500));await r.continue();});
await depo.fill("#stok-hr-lt","5");await depo.fill("#stok-hr-sebep","sayım");
const kd=depo.locator("button",{hasText:"Hareketi kaydet"});await kd.click();await depo.waitForTimeout(700);
check((await depo.inputValue("#stok-hr-lt"))==="","kayıttan sonra form hemen boşalır: "+(await depo.locator("#mesajlar").innerText()));
await kd.click().catch(()=>0);await depo.waitForTimeout(3500);
check((await db.prepare("SELECT COUNT(*) AS n FROM stok_hareket").first().catch(()=>({n:-1}))).n===once+(once<0?0:1),"hareket bir kez yazılır, önce "+once);
await cek("y41-depo-son",depo);
// 6) Ayarlar veri gelmeden kilitli
const a=await ctx.newPage();await a.route("**/api/yaghane/gun",async r=>{await new Promise(c=>setTimeout(c,3000));await r.continue();});
await a.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#ayarlar");await a.waitForTimeout(1500);
check(await a.evaluate(()=>!!document.getElementById("ayar-form").closest("[inert]")),"ayarlar okunmadan form kilitli");
check(!(await a.locator("main").innerText()).includes("kapalı (aç)"),"veri gelmeden 'kapalı (aç)' yazmaz");
const acikDugme=()=>a.evaluate(()=>[...document.querySelectorAll("main button")].filter(b=>b.offsetParent&&!b.disabled&&!b.closest("[inert]")).map(b=>b.textContent.trim()));
const erken=(await acikDugme()).filter(x=>/aç\)|Kaydet|kapat/i.test(x));check(!erken.length,"veri gelmeden ayar düğmesi basılamaz: "+erken);await cek("y41-ayar-erken",a);
await a.waitForTimeout(4500);check(await a.evaluate(()=>!document.getElementById("ayar-form").closest("[inert]")&&!document.querySelector(".ayar-bekliyor")),"veri gelince açılır");await a.close();
// 7) Boş kutuda kısayol
await p.bringToFront();await p.evaluate(()=>{location.hash="#ureticiler";});await p.waitForTimeout(1200);
const kutu=p.locator('main input[type=search]:visible').first();await kutu.focus();await p.keyboard.press("Alt+Shift+Digit3");await p.waitForTimeout(500);
check((await p.evaluate(()=>location.hash))==="#sira","boş arama kutusunda Alt+Shift+3 çalışır");
}catch(e){bad++;console.log("HATA",e.stack.slice(0,800));await p.screenshot({path:E+"y41-hata.png"}).catch(()=>0);}
check(!jsHata.length,"sayfa hatası yok: "+jsHata);
await b.close();sunucu.close();
console.log(bad?"FAIL "+bad+"/"+n:"PASS "+n+"/"+n+" YD41 tazelik");process.exit(bad?1:0);
