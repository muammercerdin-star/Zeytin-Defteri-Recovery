// YD25 + YD27 uçtan uca: TV ekranı (sıradaki sabit, liste akar, brüt/net, tam ekran çağrı, ses tercihi, tam ad onayı) ve aramada Başlat sorusu.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd25.mjs
import { createRequire } from "node:module";
const R=new URL("../../",import.meta.url).pathname;
const { baslat } = await import(R+"tests/sira_e2e/sunucu.mjs");
const chromium = createRequire(import.meta.url)(process.env.PLAYWRIGHT_YOLU).chromium;
const E=(process.env.EKRAN_KLASOR||"/tmp/sira-ekran")+"/";let n=0,bad=0;const check=(o,m)=>{n++;if(!o){bad++;console.log("FAIL "+m)}};const jsHata=[];
const { sunucu, db } = await baslat(0,{gocler:["goc-sms.sql","goc-istasyon.sql","goc-yetki.sql","goc-stok.sql","goc-destek.sql","goc-cihaz.sql","goc-kabul.sql","goc-arac.sql","goc-iz.sql","goc-dolum.sql","goc-dolum-2.sql","goc-duzeltme-sebep.sql","goc-durakla-2.sql","goc-kasa-acilis.sql","goc-stok-2.sql","goc-hak-tank.sql","goc-iz-para.sql","goc-destek-talep.sql","goc-sorgu-yuku.sql","goc-yedek-sahip.sql","goc-ad-gizli.sql"]});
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



const kayit=async(ad,kap,kasa,kg)=>{await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");await p.fill("#y-ad",ad);await p.check('input[name="y-kap"][value="'+kap+'"]',{force:true});if(kap!=="dokme")await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));await p.click("#yeni-form button[type=submit]");await p.waitForSelector("#qr-panel:not(.gizli) canvas");await p.click("#qr-kapat");await p.click("#yeni-vazgec");};
await don("sira");
for(const [a,k,n,g] of [["Ayşe Deneme","kasa",10,400],["Ayşe Denizli","kasa",12,500],["Muhammed Abdurrahman Denemeoğlu","kasa",20,900],["","kasa",5,150],["Kemal Örnek","dokme",0,1500],["Işıl Çağlayan","cuval",8,350],["Hasan Örnek","kasa",6,250],["Veli Örnek","kasa",7,300]])await kayit(a,k,n,g);
// 1) arama açıkken Başlat yine sorar
await p.fill("#ara","Veli");await p.waitForTimeout(700);await p.locator("#tablo tr").first().locator("button",{hasText:"Başlat"}).click();await p.waitForTimeout(300);
check((await p.innerText("dialog")).includes("Önünde 7 kişi bekliyor"),"aramada Başlat sorar: "+(await p.locator("#tablo tr").first().innerText()).replace(/\s+/g," "));await p.waitForTimeout(20400);await p.fill("#ara","");await p.waitForTimeout(500);
// 2) TV: saat dilimi UTC olan ekran
const durumDepo=await ctx.storageState();const tctx=await b.newContext({storageState:durumDepo,viewport:{width:1920,height:1080},locale:"tr-TR",timezoneId:"UTC"});const tv=await tctx.newPage();tv.on("pageerror",e=>jsHata.push("tv "+e.message));
const V=async(q)=>(await tv.innerText(q).catch(()=>"YOK")).replace(/\s+/g," ");
await tv.goto(S+"/yaghane/tv.html?gorunum=yeni");await tv.waitForSelector(".tv2-satir");
const tr=new Date().toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Istanbul"});check((await V("#saat")).includes(tr)||(await V("#saat")).slice(-2)-tr.slice(-2)===1,"TV Türkiye saati "+(await V("#saat"))+" / "+tr);
await db.prepare("UPDATE sira SET brut_kg = 520, dara_kg = 120, tartim_kaynak='KANTAR' WHERE sira_no = 1").run();await db.prepare("UPDATE sira SET brut_kg = 1500, tartim_kaynak='KANTAR' WHERE sira_no = 5").run();await tv.reload();await tv.waitForSelector(".tv2-satir");await tv.waitForTimeout(600);
const L=async()=>tv.evaluate(()=>[...document.querySelectorAll("#liste .tv2-satir")].map((e)=>e.innerText.replace(/\s+/g," ")));
check((await V("#kahraman-etiket"))==="SIRADAKİ MÜŞTERİ · HAZIR OLUN"&&/^1 AYŞE D\..* Net 400 kg Brüt 520 kg$/.test((await V("#isleniyor"))+" "+(await V("#isleniyor-net"))),"sıradaki kart: "+(await V("#isleniyor"))+" / "+(await V("#isleniyor-net")));
let l=await L();check(l.length===7&&/ 1 kişi$/.test(l[0])&&/ 7 kişi$/.test(l[6]),"listede sıradaki hariç herkes: "+l.join(" | "));check(l.some((x)=>x.includes("Boş tartım bekleniyor")&&x.includes("Brüt 1.500 kg")),"boş tartım yoksa öyle yazar");check(!/~\d|Sıkım hattı aktif/.test(await V("body")),"tahmini saat ve hat etiketi yok");
check((await V(".tv2-etiket"))==="SIRA"&&(await V("#sayac"))==="Toplam 8 kişi bekliyor","başlık ve sayaç");check((await V("#duyuru")).includes("Sıkım ücreti: kilo başına 5 TL ya da çıkan yağın %8'i"),"ücret bantta");check(!/ŞU AN SIKILAN|YAĞI HAZIR/.test(await V("body")),"eski bölümler yok");await tv.screenshot({path:E+"y27-ana.png"});
const akis=async(ms)=>tv.evaluate((sure)=>new Promise((bitti)=>{const li=document.getElementById("liste");const t0=performance.now();const o=[];const k=(t)=>{o.push([t,li.getBoundingClientRect().top]);if(t-t0<sure)requestAnimationFrame(k);else{let ters=0,enUzun=0,sonT=o[0][0],top=0;for(let i=1;i<o.length;i+=1){const d=o[i-1][1]-o[i][1];if(d<-1&&d>-200)ters+=1;if(d>0){top+=d;enUzun=Math.max(enUzun,o[i][0]-sonT);sonT=o[i][0];}}bitti({kare:o.length,ters,enUzunDurma:Math.round(enUzun),yol:Math.round(top)});}};requestAnimationFrame(k);}),ms);
const ak=await akis(14000);check(ak.ters===0&&ak.enUzunDurma<400&&ak.yol>420,"liste durmadan akar (veri yenilenirken de) "+JSON.stringify(ak));
await db.prepare("UPDATE sira SET gun = date(gun,'-1 day') WHERE sira_no = 3").run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();await tv.waitForFunction(()=>/dünden/.test(document.getElementById("isleniyor").innerText+document.getElementById("liste").innerText),null,{timeout:14000});check(true,"dünden kalan belli");await tv.screenshot({path:E+"y28-dun.png"});await db.prepare("UPDATE sira SET gun = date(gun,'+1 day') WHERE sira_no = 3").run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();await tv.waitForFunction(()=>!/dünden/.test(document.body.innerText),null,{timeout:14000});await tv.screenshot({path:E+"y27-akis.png"});
for(const [w,h] of [[1280,720],[1366,768],[844,390],[740,330],[1024,768],[3840,2160]]){await tv.setViewportSize({width:w,height:h});await tv.waitForTimeout(700);const o=await tv.evaluate(()=>{const p=document.getElementById("pencere").clientHeight;const r=document.querySelector(".tv2-satir").offsetHeight;return {satir:p/r,tas:document.documentElement.scrollWidth>innerWidth,bant:document.querySelector(".tv2-serit").getBoundingClientRect().bottom<=innerHeight+1,kes:[...document.querySelectorAll(".tv2-satir > *, #isleniyor > *, #isleniyor-net > *")].filter((e)=>e.scrollWidth>e.clientWidth+1).map((e)=>e.textContent)};});check(o.satir>=(w===1280?5:3)&&!o.tas&&o.bant&&!o.kes.length,w+"x"+h+" "+JSON.stringify(o));if(w===844||w===1024)await tv.screenshot({path:E+"y27-"+w+".png"});}await tv.setViewportSize({width:600,height:900});await tv.mouse.move(200,300);await tv.waitForTimeout(500);const ort=await tv.evaluate(()=>{const d=document.getElementById("ayar").getBoundingClientRect();const k=document.getElementById("kahraman").getBoundingClientRect();return {d:[d.top,d.bottom,d.right],k:k.bottom,en:innerWidth,boy:innerHeight};});check(ort.d[0]>=ort.k&&ort.d[1]<=ort.boy&&ort.d[2]<=ort.en,"dar ekranda düğmeler sıradaki kartı örtmez "+JSON.stringify(ort));await tv.screenshot({path:E+"y35-dar.png"});
await tv.setViewportSize({width:1920,height:1080});
// 3) başlat: sıradaki değişir; bitti: çağrı yok; yağ: sarı tam ekran, 20 sn, 2 dk sonra bir daha
await p.locator("#tablo tr").first().locator("button",{hasText:"Başlat"}).click();await tv.waitForFunction(()=>document.getElementById("isleniyor").textContent.startsWith("2"),null,{timeout:15000});check((await L()).length===6,"başlayan listeden düşer");
await p.waitForTimeout(1800);await p.locator("#tablo tr").first().locator("button",{hasText:/^Sıkımı bitir$/}).click();await tv.waitForTimeout(12000);check(!(await tv.isVisible("#tv-cagri")),"yağ yazılmadan çağrı yok");
await p.click("#mesajlar .mesaj-eylem");await p.waitForSelector("#biten-tablo .yag-giris");await p.fill("#biten-tablo .yag-giris","80");await p.locator("#biten-tablo form button[type=submit]").click();
await tv.waitForSelector("#tv-cagri:not(.gizli)",{timeout:15000});const c0=Date.now();check(/^YAĞINIZ HAZIR 1 AYŞE D\. OFİSE GELİN$/.test(await V("#tv-cagri")),"çağrı: "+(await V("#tv-cagri")));const kr=await tv.locator("#tv-cagri").boundingBox();check(kr.width===1920&&kr.height===1080,"tam ekran");await tv.screenshot({path:E+"y27-cagri.png"});
await tv.waitForSelector("#tv-cagri",{state:"hidden",timeout:25000});const s1=(Date.now()-c0)/1000;check(s1>15&&s1<22,"20 sn sonra kapanır "+s1);await tv.waitForSelector("#tv-cagri:not(.gizli)",{timeout:110000});const s2=(Date.now()-c0)/1000;check(s2>112&&s2<124,"2 dk sonra bir daha "+s2);
await db.prepare("UPDATE sira SET teslim = "+Date.now()+" WHERE sira_no = 1").run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();await tv.waitForSelector("#tv-cagri",{state:"hidden",timeout:14000});check((Date.now()-c0)/1000-s2<13,"teslim edilince çağrı kapanır");
// 4) ses tercihi ve tam ad onayı
await tv.mouse.move(300,300);await tv.click("#ses");await tv.waitForTimeout(800);check(await tv.isHidden("#tv-ses-kapali"),"ses açıkken uyarı yok");await tv.reload();await tv.waitForSelector(".tv2-satir");check(await tv.isVisible("#tv-ses-kapali"),"yenilenince ses kapalı uyarısı");await tv.waitForTimeout(4500);await tv.screenshot({path:E+"y25-ses.png"});
await tv.mouse.click(300,700);await tv.waitForTimeout(800);check((await tv.isHidden("#tv-ses-kapali"))&&(await tv.textContent("#ses")).includes("Ses açık"),"ekrana dokununca ses açılır");
await tv.click("#ayar");await tv.check("#ayar-tam-ad");await tv.click("#ayar-form button[type=submit]");check((await V("#ayar-tam-ad-not")).includes("Salondaki herkes")&&!(await V("#liste")).toLocaleLowerCase("tr").includes("denizli"),"tam ad önce sorar");await tv.screenshot({path:E+"y25-tamad.png"});
await tv.click("#ayar-form button[type=submit]");await tv.waitForFunction(()=>document.getElementById("liste").textContent.includes("Abdurrahman Denemeoğlu"));await tv.waitForTimeout(5000);await tv.screenshot({path:E+"y27-tamad.png"});
const cn=await tv.evaluate(()=>{window.__soz=[];window.speechSynthesis.speak=(u)=>window.__soz.push(u.text);const li=[...document.querySelectorAll("#liste .tv2-satir")].find((x)=>x.textContent.includes("Abdurrahman"));return Number(li.querySelector(".tv2-no").textContent);});
await db.prepare("UPDATE sira SET durum='bitti', bitis="+Date.now()+", yag_kg=60 WHERE sira_no = "+cn).run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
await tv.waitForFunction(()=>window.__soz.length>0,null,{timeout:20000});const soz=await tv.evaluate(()=>window.__soz);check(soz[0]==="Sıra "+cn+", Muhammed Abdurrahman Denemeoğlu, yağınız hazır.","tam ad açıkken ses soyadı da okur: "+soz.join("|"));
// YD29: çiftçi istemezse TV'de yalnız kod
await don("sira");await p.waitForSelector("#tablo tr");await p.waitForTimeout(800);
const gs=p.locator("#tablo tr",{hasText:"Kemal"}).first();await gs.locator("button",{hasText:"⋯"}).click();await p.locator("button",{hasText:"TV'de adını gizle"}).click();
await tv.waitForFunction(()=>!/Kemal/.test(document.body.innerText)&&!/KEMAL/.test(document.body.innerText),null,{timeout:15000});check(true,"gizlenen ad TV'den kalkar");await p.waitForTimeout(500);
await p.locator("#tablo tr").nth(3).scrollIntoViewIfNeeded().catch(()=>{});await p.screenshot({path:E+"y29-panel.png"});
await p.locator("button",{hasText:/Yeni müşteri/}).first().click();await p.waitForSelector("#y-ad-gizli",{state:"visible"});await p.fill("#y-ad","Gizem Saklı");await p.fill("#y-kasa","4");await p.fill("#y-kg","180");await p.check("#y-ad-gizli");await p.screenshot({path:E+"y29-form.png"});await p.locator("#yeni-form button[type=submit]").click();
await tv.waitForFunction(()=>/180 kg/.test(document.getElementById("liste").innerText),null,{timeout:15000});check(!/GİZEM|Gizem/.test(await tv.innerText("body"))&&!(await p.isChecked("#y-ad-gizli")),"işaretle açılan kayıt TV'de kodla; kutu sıfırlanır");
// YD33: dokunmatik telefon — ses yalnız gerçekten çıkabiliyorsa açık sayılır; çağrı sürerken dokununca o çağrı çalar
const dctx=await b.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,locale:"tr-TR",timezoneId:"Europe/Istanbul",storageState:await tctx.storageState()});const dk=await dctx.newPage();dk.on("pageerror",e=>jsHata.push(e.message));
await dk.addInitScript(()=>{window.__osc=0;window.__soz=[];const y=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){if(this.state==="running")window.__osc+=1;return y.call(this);};speechSynthesis.speak=(u)=>window.__soz.push(u.text);});
await dk.goto(S+"/yaghane/tv.html?gorunum=yeni");await dk.waitForSelector(".tv2-satir");await dk.waitForTimeout(900);check(await dk.isVisible("#tv-ses-kapali"),"dokunmadan önce Ses kapalı yazar");
const dn=await dk.evaluate(()=>Number(document.querySelector("#liste .tv2-no").textContent));await db.prepare("UPDATE sira SET durum='bitti', bitis="+Date.now()+", yag_kg=70 WHERE id=(SELECT id FROM sira WHERE sira_no="+dn+" AND durum='sirada' LIMIT 1)").run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
await dk.waitForSelector("#tv-cagri:not(.gizli)",{timeout:20000});await dk.waitForTimeout(800);check((await dk.evaluate(()=>window.__osc))===0,"dokunulmadan ses yok");await dk.screenshot({path:E+"y33-sessiz-cagri.png"});
await dk.touchscreen.tap(400,300);await dk.waitForTimeout(3200);const dr=await dk.evaluate(()=>({osc:window.__osc,soz:window.__soz}));check(dr.osc===6&&dr.soz.length===1&&/yağınız hazır/.test(dr.soz[0]),"parmakla dokununca o çağrı bir kez çalar ve okur: "+JSON.stringify(dr));check(await dk.isHidden("#tv-ses-kapali"),"uyarı kalkar");
await dctx.close();await tctx.close();
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y25-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD25 + YD27 TV ekranı (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
