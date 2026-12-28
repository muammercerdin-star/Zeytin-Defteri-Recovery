// YD23 uçtan uca (gerçek tarayıcı): atlanan gün, büyük tutar, teslim süzgeci, hızlı üretici kartı, fazla tahsilat.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd23.mjs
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
await p.waitForURL("**/ofis.html");
await p.goto(S + "/yaghane/ofis.html?saha=0#anahtar");
await p.waitForSelector("#anahtar-icerik button");
await p.waitForTimeout(600);
await sihirbaz();
await p.click("#anahtar-icerik button");await p.waitForFunction(()=>localStorage.getItem("zs_anahtar_ornekyaghane"));
const ay=await ctx.request.put(S+"/api/yaghane/ayar",{data:{kasa_acik:1,ucret_kg:5,hak_orani:8,kapasite_kg_saat:1500,yag_birimi:"litre"},headers:{Origin:S}});
console.log("ayar",ay.status(),(await ay.text()).slice(0,150));
await don("ozet");await cek("0-bos-gun");
const ekle=async(ad,kg,kasa)=>{
 await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");
 await p.fill("#y-ad",ad);await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));await p.click("#yeni-form button[type=submit]");
 await p.waitForSelector("#qr-panel:not(.gizli) canvas");const kod=((await p.textContent("#qr-kod")).match(/Kod (\d+)/)||[])[1];
 await p.click("#qr-kapat");await p.click("#yeni-vazgec");return kod;};
const bitir=async(kod,yag)=>{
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



const T=async(q)=>(await p.innerText(q).catch(()=>"YOK")).replace(/\s+/g," ");
const say=async(t)=>(await db.prepare("SELECT COUNT(*) c FROM "+t).first()).c;
const gunu=(k)=>new Date(Date.now()-5*3600e3-k*864e5+3*3600e3).toISOString().slice(0,10);
const temizMesaj=()=>p.evaluate(()=>document.activeElement&&document.activeElement.blur());
// 1) iki gün önce kapatıldı, dün atlandı
await don("gunsonu");await p.fill("#gunsonu-gun",gunu(2));await p.waitForTimeout(1200);
await p.fill("#gunsonu-acilis","1000");await p.fill("#gunsonu-sayilan","1000");await p.click("#gunsonu-kapat-fissiz");await p.waitForSelector("#gunsonu-kapali");
const sira=await p.$$eval("#gunsonu-dugmeler button",(l)=>l.map((b)=>b.id+"|"+b.classList.contains("ana")));
check(sira[0].startsWith("gunsonu-yazdir")&&sira.every((x)=>x.endsWith("false")),"kapalı günde önce yazdırma, yeşil düğme yok: "+sira);await cek("y23-kapali");
await don("kasa");check((await T(".panel-atlanan-gun")).includes("kapatılmamış"),"Kasa: atlanan gün uyarısı");await cek("y23-kasa");
check((await p.locator("#kasa-masraf-gir").count())===0&&(await p.locator("#ust-masraf-gir").count())===1,"tek Masraf gir");
await don("gunsonu");check((await T(".panel-atlanan-gun")).includes("kapatılmamış"),"Gün sonu: atlanan gün uyarısı");await cek("y23-gunsonu");
await p.click(".panel-atlanan-gun button");await p.waitForTimeout(1200);check((await p.inputValue("#gunsonu-gun"))===gunu(1),"uyarıdaki düğme atlanan günü açar");
check((await p.locator(".panel-atlanan-gun").count())===0,"atlanan günün kendisinde uyarı yok");
// 2) büyük masraf
await don("kasa");
await p.locator(".panel-hizli-masraf").getByRole("button",{name:"Mazot"}).click();for(const x of ["","0","-50"]){await p.fill("#kasa-masraf-tutar",x);await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(250);}
check((await say("kasa_hareket"))===0,"boş, 0 ve eksi masraf yazılmaz");
await p.fill("#kasa-masraf-tutar","180000");await p.dblclick("#kasa-masraf-kaydet");await p.waitForTimeout(500);
check((await say("kasa_hareket"))===0&&(await T("[data-tutar-onay]")).includes("180.000 TL yazdın"),"180.000 TL sorulur, çift tık onay sayılmaz");await cek("y23-buyuk");
await p.fill("#kasa-masraf-tutar","1800");check((await p.locator("[data-tutar-onay]").count())===0&&(await T("#kasa-masraf-kaydet"))==="Masrafı kaydet","tutar değişince soru kalkar");
await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(1200);check((await say("kasa_hareket"))===1,"1.800 TL sormadan yazılır");
await p.locator(".panel-hizli-masraf").getByRole("button",{name:"Mazot"}).click();await p.fill("#kasa-masraf-tutar","60000");await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(900);await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(1200);check((await say("kasa_hareket"))===2,"ikinci basışta yazılır");
// 3) teslim süzgeci ve hızlı kart
const a=await ekle("Deneme Altı",1000,20);await bitir(a,200);const c=await ekle("Deneme Yedi",500,10);await bitir(c,0);
await don("teslim");const gor=()=>p.$$eval("#biten-tablo tr",(l)=>l.filter((t)=>t.offsetParent&&t.dataset.siraId).map((t)=>t.dataset.yag));
check((await T("#v6-teslim-suzgec")).includes("Yağı hazır (1)"),"süzgeç sayısı: "+(await T("#v6-teslim-suzgec")));check((await gor()).length===2,"hepsi 2 satır");
await p.click('[data-teslim-suzgec="hazir"]');check(JSON.stringify(await gor())==='["hazir"]',"yağı hazır süzgeci");await cek("y23-teslim");
await p.locator("#biten-tablo tr").filter({hasText:a}).locator("button",{hasText:"Teslim et"}).click();
await p.click("#teslim-uretici-degistir");
await p.waitForSelector("#teslim-hizli-uretici");
await cek("y23-hizli");
await p.click("#teslim-hizli-uretici");await p.waitForSelector(".panel-uretici-secili:not(.bos)");check((await T("#teslim-uretici")).includes("Deneme Altı")&&(await say("uretici"))===1,"tek basışta kart açıldı ve seçildi");
await p.fill("#teslim-nakit","1000");await p.fill("#teslim-veresiye","4000");await p.waitForTimeout(400);await p.click("#teslim-fissiz");await p.waitForFunction(()=>location.hash==="#teslim");await p.waitForTimeout(900);
check(!(await p.evaluate(()=>document.documentElement.dataset.v6Teslim))&&(await gor()).length===1,"hazır kalmayınca süzgeç Hepsi'ne döner");
// 4) fazla tahsilat
const uid=(await db.prepare("SELECT id FROM uretici").first()).id;await don("uretici/"+uid);const once=await say("cari_hareket");
if(!(await p.locator("#tahsilat-tutar").count()))await p.locator("button",{hasText:/Tahsilat al/}).last().click();
await p.fill("#tahsilat-tutar","40000");await p.locator("form:has(#tahsilat-tutar) button[type=submit]").click();await p.waitForTimeout(900);
check((await say("cari_hareket"))===once&&(await T("[data-tutar-onay]")).includes("Borcu 4.000 TL"),"borçtan fazla tahsilat sorulur: "+(await T("[data-tutar-onay]")));await cek("y23-tahsilat");
await p.fill("#tahsilat-tutar","4000");await p.locator("form:has(#tahsilat-tutar) button[type=submit]").click();await p.waitForTimeout(1500);check((await say("cari_hareket"))===once+1,"borç kadar tahsilat sormadan yazılır");
for(const h of ["kasa","gunsonu","teslim"]){await p.setViewportSize({width:390,height:844});await don(h);const w=await p.evaluate(()=>document.documentElement.scrollWidth);check(w<=391,h+" telefonda taşma "+w);await cek("y23-tel-"+h);}
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y23-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD23 para sayfaları (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
