// YD25 uçtan uca: TV ekranı (Türkiye saati, önünde kaç kişi, yağı ölçülüyor, kodlu çağrı, ses tercihi, tam ad onayı) ve aramada Başlat sorusu.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd25.mjs
import { createRequire } from "node:module";
const R=new URL("../../",import.meta.url).pathname;
const { baslat } = await import(R+"tests/sira_e2e/sunucu.mjs");
const chromium = createRequire(import.meta.url)(process.env.PLAYWRIGHT_YOLU).chromium;
const E=(process.env.EKRAN_KLASOR||"/tmp/sira-ekran")+"/";let n=0,bad=0;const check=(o,m)=>{n++;if(!o){bad++;console.log("FAIL "+m)}};const jsHata=[];
const { sunucu, db } = await baslat(0,{gocler:["goc-sms.sql","goc-istasyon.sql","goc-yetki.sql","goc-stok.sql","goc-destek.sql","goc-cihaz.sql","goc-kabul.sql","goc-arac.sql","goc-iz.sql","goc-dolum.sql","goc-dolum-2.sql","goc-duzeltme-sebep.sql","goc-durakla-2.sql","goc-kasa-acilis.sql","goc-stok-2.sql","goc-hak-tank.sql","goc-iz-para.sql","goc-destek-talep.sql","goc-sorgu-yuku.sql","goc-yedek-sahip.sql"]});
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
const S="http://localhost:"+sunucu.address().port;
const b=await chromium.launch({executablePath:process.env.CHROME_YOLU||"/usr/bin/google-chrome",args:["--no-sandbox"]});
const ctx=await b.newContext({viewport:{width:1366,height:900},locale:"tr-TR",timezoneId:"Europe/Istanbul"});
const p=await ctx.newPage(); p.setDefaultTimeout(15000);
p.on("pageerror",e=>jsHata.push(e.message));
p.on("console",m=>{if(m.type()==="error")console.log("KONSOL",m.text().slice(0,160))});
const sihirbaz=()=>p.evaluate(()=>{const k=document.getElementById("ilk-kurulum-sihirbazi");if(k)k.remove();});
async function don(hash){await p.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#"+hash);await p.reload();await p.waitForTimeout(2500);await sihirbaz();}
let i=0;
const cek=async(ad,s=p)=>{await s.waitForTimeout(1500);await s.screenshot({path:E+ad+".png",fullPage:true});};
try{
await p.goto(S+"/yaghane/");await p.fill("#ad","ofis1");await p.fill("#sifre","ofis-sifresi-1");await p.click("#gir");
await p.waitForURL("**/ofis.html");await p.waitForSelector("#anahtar-icerik button");await p.waitForTimeout(600);await sihirbaz();
await p.click("#anahtar-icerik button");await p.waitForFunction(()=>localStorage.getItem("zs_anahtar_ornekyaghane"));
const ay=await ctx.request.put(S+"/api/yaghane/ayar",{data:{kasa_acik:1,ucret_kg:5,hak_orani:8,kapasite_kg_saat:1500,yag_birimi:"litre"},headers:{Origin:S}});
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
 const bt=s.locator("button",{hasText:/^Bitti$/});await bt.waitFor();await p.waitForTimeout(400);await bt.click();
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
const masraf=async(tl,n)=>{await p.click("#ust-masraf-gir");await p.waitForSelector("#kasa-masraf-tutar");await p.fill("#kasa-masraf-tutar",String(tl));await p.fill("#kasa-masraf-not",n);await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(1200);};



const kayit=async(ad,kap,kasa,kg)=>{await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");await p.fill("#y-ad",ad);await p.check('input[name="y-kap"][value="'+kap+'"]',{force:true});if(kap!=="dokme")await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));await p.click("#yeni-form button[type=submit]");await p.waitForSelector("#qr-panel:not(.gizli) canvas");await p.click("#qr-kapat");await p.click("#yeni-vazgec");};
await don("sira");
for(const [a,k,n,g] of [["Ayşe Deneme","kasa",10,400],["Ayşe Denizli","kasa",12,500],["Muhammed Abdurrahman Denemeoğlu","kasa",20,900],["","kasa",5,150],["Kemal Örnek","dokme",0,1500],["Işıl Çağlayan","cuval",8,350],["Hasan Örnek","kasa",6,250],["Veli Örnek","kasa",7,300]])await kayit(a,k,n,g);
// 1) arama açıkken Başlat yine sorar
await p.fill("#ara","Veli");await p.waitForTimeout(700);await p.locator("#tablo tr").first().locator("button",{hasText:"Başlat"}).click();await p.waitForTimeout(300);
check((await p.locator("#tablo tr").first().innerText()).includes("Önünde 7 kişi var"),"aramada Başlat sorar: "+(await p.locator("#tablo tr").first().innerText()).replace(/\s+/g," "));await p.waitForTimeout(6200);await p.fill("#ara","");await p.waitForTimeout(500);
// 2) TV: saat dilimi UTC olan ekran
const durumDepo=await ctx.storageState();const tctx=await b.newContext({storageState:durumDepo,viewport:{width:1920,height:1080},locale:"tr-TR",timezoneId:"UTC"});const tv=await tctx.newPage();tv.on("pageerror",e=>jsHata.push("tv "+e.message));
const V=async(q)=>(await tv.innerText(q).catch(()=>"YOK")).replace(/\s+/g," ");
await tv.goto(S+"/yaghane/tv.html?gorunum=yeni");await tv.waitForSelector(".tv2-satir");
const tr=new Date().toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Istanbul"});check((await V("#saat")).includes(tr)||(await V("#saat")).slice(-2)-tr.slice(-2)===1,"TV Türkiye saati "+(await V("#saat"))+" / "+tr);
check(/Sıradaki · ~/.test(await V("#liste .tv2-satir:nth-child(1)"))&&/Önünde 3 kişi · ~/.test(await V("#liste .tv2-satir:nth-child(4)")),"önünde kişi: "+(await V("#liste .tv2-satir:nth-child(4)")));
check((await V(".tv2-etiket"))==="SIRA BEKLEYENLER","başlık sade");await tv.screenshot({path:E+"y25-bekleyen.png"});
// 3) başlat, bitti, ölçülüyor, yağ
await p.locator("#tablo tr").first().locator("button",{hasText:"Başlat"}).click();await tv.waitForFunction(()=>document.getElementById("isleniyor").textContent.includes("Ayşe D."),null,{timeout:15000});check((await V("#kahraman-etiket"))==="ŞU AN SIKILAN","kahraman etiketi");
await p.waitForTimeout(1800);await p.locator("#tablo tr").first().locator("button",{hasText:/^Bitti$/}).click();await tv.waitForSelector("#tv-cagri:not(.gizli)",{timeout:15000});
check(/^Sıkımınız bitti · 1 · Kod \d+ · Yağınız ölçülüyor$/.test(await V("#tv-cagri")),"çağrı: "+(await V("#tv-cagri")));check((await V("#hazir")).toLocaleLowerCase("tr").includes("yağı ölçülüyor"),"ölçülüyor listede: "+(await V("#hazir")));await tv.screenshot({path:E+"y25-olcum.png"});
await p.click("#mesajlar .mesaj-eylem");await p.waitForSelector("#biten-tablo .yag-giris");await p.fill("#biten-tablo .yag-giris","80");await p.locator("#biten-tablo form button[type=submit]").click();
await tv.waitForFunction(()=>document.getElementById("tv-cagri").textContent.includes("Ofise geçebilirsiniz"),null,{timeout:15000});check(!(await V("#hazir")).toLocaleLowerCase("tr").includes("ölçülüyor"),"yağ yazılınca hazır");
check((await tv.locator("#anons").evaluate((e)=>getComputedStyle(e).display))==="none","kutu açıkken şerit gizli");await tv.screenshot({path:E+"y25-hazir.png"});
// 4) ses tercihi ve tam ad onayı
await tv.mouse.move(300,300);await tv.click("#ses");check(await tv.isHidden("#tv-ses-kapali"),"ses açıkken uyarı yok");await tv.reload();await tv.waitForSelector(".tv2-satir");check(await tv.isVisible("#tv-ses-kapali"),"yenilenince ses kapalı uyarısı");await tv.waitForTimeout(4500);await tv.screenshot({path:E+"y25-ses.png"});
await tv.mouse.click(300,700);check((await tv.isHidden("#tv-ses-kapali"))&&(await tv.textContent("#ses")).includes("Ses açık"),"ekrana dokununca ses açılır");
await tv.click("#ayar");await tv.check("#ayar-tam-ad");await tv.click("#ayar-form button[type=submit]");check((await V("#ayar-tam-ad-not")).includes("Salondaki herkes")&&!(await V("#liste")).toLocaleLowerCase("tr").includes("denizli"),"tam ad önce sorar");await tv.screenshot({path:E+"y25-tamad.png"});
await tv.click("#ayar-kapat");for(const [w,h] of [[1280,720],[1366,768]]){await tv.setViewportSize({width:w,height:h});await tv.waitForTimeout(700);const k=await tv.evaluate(()=>[...document.querySelectorAll(".tv2-ad-metin,.tv2-tahmini,.tv2-hazir-kart")].filter((e)=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map((e)=>e.textContent));check(k.length===0&&(await tv.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)),w+" kesik yok "+k);}await tv.screenshot({path:E+"y25-1366.png"});await tctx.close();
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y25-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD25 TV ekranı (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
