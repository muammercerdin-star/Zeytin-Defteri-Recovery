// YD26 uçtan uca: çiftçi sayfası (yağ ölçülüyor, günlü saat, ya da, sıramı bul) ve TV'de geç yazılan yağ çağrısı.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd26.mjs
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
await don("sira");await kayit("Deneme Bir","kasa",9,450);await kayit("Deneme İki","dokme",0,700);
const satirlar=(await db.prepare("SELECT id,kod,token FROM sira ORDER BY id").all()).results;const [k1,k2]=satirlar;
const cctx=await b.newContext({viewport:{width:390,height:844},locale:"tr-TR",timezoneId:"Europe/Istanbul"});const c=await cctx.newPage();c.on("pageerror",e=>jsHata.push("c "+e.message));const C=async(q)=>(await c.innerText(q).catch(()=>"YOK")).replace(/\s+/g," ");
const tv=await ctx.newPage();await tv.goto(S+"/yaghane/tv.html?gorunum=yeni");await tv.waitForSelector(".tv2-satir");
// 1) sıramı bul: sade etiketler, ad hatırlanır
await c.goto(S+"/bul/");check((await C("main")).includes("Bunlardan birini seç"),"sade etiket");await c.fill("#fabrika","ornekyaghane");await c.fill("#kod",k1.kod);await c.check('input[name="ek_tur"][value="kasa"]',{force:true});check((await C("#ek-etiket"))==="Kaç kasa ya da çuval getirdin?","kasa etiketi");const tas=await c.evaluate(()=>[...document.querySelectorAll("#ek-tur label")].filter((l)=>l.scrollWidth>l.clientWidth+1).map((l)=>l.textContent));check(tas.length===0,"seçenek yazısı taşmıyor "+tas);await c.screenshot({path:E+"y26-bul.png",fullPage:true});
await c.fill("#ek","9");await c.click("button[type=submit]");await c.waitForSelector("#icerik:not(.gizli)");
check(/^(bugün|yarın) \d\d:\d\d civarı$/.test(await C("#saat"))&&(await C("#saat-etiket"))==="Zeytininizin sıkılacağı saat","günlü saat: "+(await C("#saat")));check((await C("#gelis-not")).includes("20 dakika önce gelin"),"ne zaman geleyim notu");await c.screenshot({path:E+"y26-sirada.png",fullPage:true});
await c.goto(S+"/bul/");check((await c.inputValue("#fabrika"))==="ornekyaghane","yağhane adı hatırlandı");await c.goto(S+"/s/"+k1.token);
// 2) bitti, yağ yok
await p.locator("#tablo tr").first().locator("button",{hasText:"Başlat"}).click();await p.waitForTimeout(1900);await c.reload();await c.waitForSelector("#icerik:not(.gizli)");check(await c.isHidden("#gelis-not"),"işlenirken geliş notu yok");
await p.locator("#tablo tr").first().locator("button",{hasText:/^Sıkımı bitir$/}).click();await p.waitForTimeout(900);await c.reload();await c.waitForSelector("#icerik:not(.gizli)");
check((await C("#baslik"))==="Sıkım bitti · yağınız ölçülüyor"&&!(await c.locator('#adimlar li[data-adim="bitti"]').getAttribute("class")).includes("tamam"),"yağ yokken hazır demez: "+(await C("#baslik")));await c.screenshot({path:E+"y26-olcum.png",fullPage:true});
// 3) Bitti'den dakikalar sonra yazılan yağ: ölçülürken çağrı yok, yazılınca TV çağırır
await db.prepare("UPDATE sira SET bitis = bitis - 180000 WHERE id = "+Number(k1.id)).run();await tv.waitForTimeout(12000);check(!(await tv.isVisible("#tv-cagri")),"ölçülürken çağrı yok");
await don("bitenler");const s=p.locator("#biten-tablo tr").filter({hasText:k1.kod});await s.locator("button",{hasText:"Yağ yaz"}).click();await s.locator("input").first().fill("90");await s.locator("button[type=submit]").click();
await tv.waitForSelector("#tv-cagri:not(.gizli)",{timeout:15000});check(/YAĞINIZ HAZIR[\s\S]*1[\s\S]*OFİSE GELİN/.test(await tv.innerText("#tv-cagri")),"geç yazılan yağda çağrı: "+(await tv.innerText("#tv-cagri")));
await c.reload();await c.waitForSelector("#icerik:not(.gizli)");const m=await C("#onunde");check((await C("#baslik"))==="Bitti · yağınız hazır"&&m.includes("para ile 2.250 TL (5 TL/kg) ya da yağ ile 7,2 litre hak yağı (size 82,8 litre kalır)"),"ya da: "+m);await c.screenshot({path:E+"y26-hazir.png",fullPage:true});
check((await c.evaluate(()=>document.documentElement.scrollWidth))<=390,"telefonda taşma yok");await cctx.close();
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y26-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD26 çiftçi sayfası (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
