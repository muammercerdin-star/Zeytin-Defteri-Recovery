// YD38 uçtan uca: depoda yarım form varken sayılar tazelenir, "1.000" bindir, harf pirinayı silmez, dün sıkılıp bugün teslim edilen Bitenler'de.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd38.mjs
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
await kayit("Depo Bir","kasa",5,300);await kayit("Dün Biten","kasa",5,300);
const O={headers:{Origin:S}};const simdi=Date.now();
const mesajlar=()=>p.locator("#mesajlar").innerText();
await don("depo");await p.waitForSelector("#panel-stok-depo");
await p.locator("#panel-stok-depo button",{hasText:"+ Tank ekle"}).click();await p.fill("#stok-tank-ad","Hak Bir");await p.fill("#stok-tank-kap","2.000");await p.click("button:has-text(\"Tankı ekle\")");
await p.waitForSelector("[data-bolum=tanklar] article:has-text(\"Hak Bir\")");check((await p.innerText("[data-bolum=tanklar] article")).includes("2.000 lt"),"2.000 lt kapasite iki bindir: "+(await p.innerText("[data-bolum=tanklar] article")).replace(/\n/g," "));
const hareket=async(yon,lt)=>{await p.selectOption("#stok-hr-yon",yon);await p.fill("#stok-hr-lt",lt);await p.fill("#stok-hr-sebep","deneme");await p.click("button:has-text(\"Hareketi kaydet\")");await p.waitForTimeout(900);};
await hareket("GIRIS","1.500");check((await p.innerText("[data-bolum=tanklar] article")).includes("1.500 lt / 2.000 lt"),"1.500 giriş: "+(await p.innerText("[data-bolum=tanklar] article")).replace(/\n/g," "));
check((await p.innerText("[data-bolum=hareketler]")).includes("yazan: "),"harekette yazan kişi");
await hareket("GIRIS","600");check((await mesajlar()).includes("500 lt yer var"),"kapasiteyi aşan giriş durur: "+(await mesajlar()).slice(-160));
await hareket("CIKIS","1.900");check((await mesajlar()).includes("bu kadar yağ yok"),"1.900 çıkış 1 lt sayılmaz");await cek("y38-depo");
// yarım form varken dışarıdan hareket
await p.fill("#stok-hr-lt","7");await p.fill("#stok-hr-sebep","yarım yazı");
const hepsi=await db.prepare("SELECT id, tank_id, aciklama_sifreli FROM stok_hareket LIMIT 1").first();
const r=await ctx.request.post(S+"/api/yaghane/depo",{...O,data:{islem:"duzeltme",op_id:"op-yd38-disaridan",tank_id:hepsi.tank_id,yon:"CIKIS",lt:300,aciklama_sifreli:hepsi.aciklama_sifreli}});check(r.status()===201,"dış hareket "+r.status());
await p.evaluate(()=>{location.hash="#ozet";});await p.waitForTimeout(400);await p.reload();await don("depo");await p.waitForSelector("#stok-hr-lt");
await p.fill("#stok-hr-lt","7");await p.fill("#stok-hr-sebep","yarım yazı");await p.click("h1");
await p.evaluate(async()=>{const m=await import("/yaghane/js/stok.js");const i=m.stokOnbellekTemizle;window.__t=i;});
await ctx.request.post(S+"/api/yaghane/depo",{...O,data:{islem:"duzeltme",op_id:"op-yd38-disaridan2",tank_id:hepsi.tank_id,yon:"CIKIS",lt:200,aciklama_sifreli:hepsi.aciklama_sifreli}});
await p.evaluate(()=>window.__t());await p.waitForTimeout(1500);
const kart=(await p.innerText("[data-bolum=tanklar] article")).replace(/\n/g," ");check(kart.includes("1.000 lt / 2.000 lt"),"yarım form varken tank kartı tazelenir: "+kart);check((await p.inputValue("#stok-hr-lt"))==="7"&&(await p.inputValue("#stok-hr-sebep"))==="yarım yazı","yarım yazı korunur");check((await p.innerText("[data-bolum=hareketler]")).includes("200 lt"),"hareket listesi tazelenir");
await p.fill("#stok-hr-lt","");await p.fill("#stok-hr-sebep","");
// ambalaj
await don("ambalaj");await p.waitForSelector("#amb-adet");await p.fill("#amb-adet","2,5");await p.click("form:has(#amb-adet) button[type=submit]");await p.waitForTimeout(300);check((await mesajlar()).includes("Adet tam sayı"),"buçuklu adet durur");await p.fill("#amb-adet","1.200");await p.click("form:has(#amb-adet) button[type=submit]");await p.waitForTimeout(1000);check((await p.innerText("[data-bolum=stok]")).includes("1200 adet"),"1.200 adet bin iki yüzdür");await cek("y38-ambalaj");
// pirina
await don("pirina");await p.waitForSelector("#pirina-ton");const pk=async(t)=>{await p.fill("#pirina-ton",t);await p.click("form:has(#pirina-ton) button[type=submit]");await p.waitForTimeout(900);};
await pk("4,5");await pk("beş");check((await p.innerText("[data-bolum=ozet]")).includes("4,5 ton")&&(await mesajlar()).includes("rakamla"),"harf günün pirinasını silmez");
await p.fill("#pirina-gun","2099-01-01");await pk("1");check((await mesajlar()).includes("İleri bir güne"),"ileri gün durur");await cek("y38-pirina");
// dün biten, bugün teslim edilen
await db.prepare("UPDATE sira SET gun=date(gun,'-1 day'),durum='bitti',baslama=?,bitis=?,yag_kg=60,teslim=? WHERE sira_no=2").bind(simdi-26*3600e3,simdi-25*3600e3,simdi).run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
await p.reload();await don("bitenler");await p.waitForSelector("#biten-tablo tr:has-text(\"Dün Biten\")",{timeout:9000});check((await p.innerText("#v6-bitenler-kartlar")).includes("1 kişi"),"dün biten bugün teslim: listede ve sayıda");await cek("y38-biten");
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y38-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD38 depo, teneke, pirina (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
