// YD24 uçtan uca: fazla sıfır, aynı isim notu, sonraki müşteri, sıra atlayan Başlat sorusu, Bitti bildirimi, yapışık bildirim.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd24.mjs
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



const T=async(q)=>(await p.innerText(q).catch(()=>"YOK")).replace(/\s+/g," ");
const say=async()=>(await db.prepare("SELECT COUNT(*) c FROM sira").first()).c;
const gor=(q)=>p.evaluate((x)=>{const e=document.querySelector(x);if(!e||!e.offsetParent)return false;const r=e.getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=innerHeight;},q);
const doldur=async(ad,kap,kasa,kg)=>{await p.fill("#y-ad",ad);await p.check('input[name="y-kap"][value="'+kap+'"]',{force:true});if(kap!=="dokme")await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));};
const gonder=async()=>{await p.click("#yeni-form button[type=submit]");await p.waitForTimeout(900);};
await don("sira");await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");
// 1) fazla sıfır: dökme ve kasalı
await doldur("Deneme On","dokme",0,"80000");check((await T("#v6-yeni-net-alt")).includes("bir sıfır fazla"),"yazarken uyarı: "+(await T("#v6-yeni-net-alt")));await cek("y24-sifir");
await gonder();check((await say())===0&&(await T("#y-hata")).includes("80.000 kg yazdın")&&(await gor("#y-hata")),"dökme 80.000 sorulur, kayıt yok, uyarı görünür");
await p.fill("#y-kg","1500");await gonder();check((await say())===1,"1.500 dökme sormadan yazılır");
// 2) sonraki müşteri
await p.waitForSelector("#qr-sonraki");await cek("y24-qr");await p.click("#qr-sonraki");await p.waitForTimeout(400);
check((await p.evaluate(()=>document.activeElement.id))==="y-ad"&&(await p.isHidden("#qr-panel"))&&(await p.inputValue("#y-ad"))==="","Sonraki müşteri: boş form, imleç isimde");
// 3) aynı isim
await p.fill("#y-ad","deneme on");check((await T("#y-ad-sirada")).includes("zaten sırada: sıra 1"),"aynı isim notu: "+(await T("#y-ad-sirada")));await cek("y24-ayni");
await p.fill("#y-ad","Deneme Sekiz");check(await p.isHidden("#y-ad-sirada"),"başka isimde not yok");
await doldur("Deneme Sekiz","kasa",20,800);await gonder();await p.click("#qr-sonraki");await doldur("Deneme Dokuz","cuval",10,400);await gonder();await p.click("#qr-kapat");
if(await p.isVisible("#yeni-vazgec"))await p.click("#yeni-vazgec");
check((await say())===3,"üç kayıt");check(/3 kişi bekliyor · 2\.700 kg/.test(await T("#sira-kisa-ozet")),"üstte özet: "+(await T("#sira-kisa-ozet")));
// 4) sıra atlayan Başlat sorar
const satir=(m)=>p.locator("#tablo tr").filter({hasText:m});const durum=async()=>(await db.prepare("SELECT group_concat(durum) d FROM (SELECT durum FROM sira ORDER BY id)").first()).d;
await satir("Deneme Dokuz").locator("button",{hasText:"Başlat"}).click();await p.waitForTimeout(500);
check((await durum())==="sirada,sirada,sirada"&&(await p.innerText("dialog")).includes("Önünde 2 kişi bekliyor"),"sıra atlayan Başlat sorar");await cek("y24-baslat");
await p.waitForTimeout(20400);check(await p.locator("dialog").count() === 0 && (await satir("Deneme Dokuz").locator("button",{hasText:/^Başlat$/}).count())===1,"20 sn sonra soru kalkar");
await satir("Deneme Dokuz").locator("button",{hasText:"Başlat"}).click();await p.waitForTimeout(900);await p.locator("dialog button",{hasText:"Yine de başlat"}).click();await p.waitForTimeout(1800);
check((await durum())==="sirada,sirada,isleniyor","ikinci basışta başlar");
// 5) Bitti: bildirim, çift basma, yağı yaz
await p.waitForTimeout(1700);const bt=satir("Deneme Dokuz").locator("button",{hasText:/^Sıkımı bitir$/});const kutu=await bt.boundingBox();await p.mouse.click(kutu.x+10,kutu.y+10);await p.waitForTimeout(700);await p.mouse.click(kutu.x+10,kutu.y+10);await p.waitForTimeout(900);
check((await durum())==="sirada,sirada,bitti","Bitti'den hemen sonraki basış başkasını başlatmaz: "+(await durum()));
check((await T("#mesajlar")).includes("Sıkım tamamlandı") && (await T("#mesajlar")).includes("Geri al"),"Bitti bildirimi: "+(await T("#mesajlar")));await cek("y24-bitti");
await p.click("#mesajlar .mesaj-eylem");await p.waitForSelector("#biten-tablo .yag-giris");check((await p.evaluate(()=>location.hash))==="#bitenler","Yağı yaz formu açılır");
for(const y of ["8000","200"]){await p.fill("#biten-tablo .yag-giris",y);await p.locator("#biten-tablo form button[type=submit]").click();await p.waitForTimeout(400);}
check((await db.prepare("SELECT COUNT(*) c FROM sira WHERE yag_kg IS NOT NULL").first()).c===0,"8.000 ve 200 lt (400 kg) sormadan yazılmaz");
// 6) arama boş metni ve ilk sıradaki Başlat sormaz
await don("sira");await p.fill("#ara","yokboyle");await p.waitForTimeout(600);check((await T("#tablo")).includes("Bu seçimle eşleşen kayıt yok"),"arama boş metni");await p.fill("#ara","");await p.waitForTimeout(600);
await p.locator("#tablo tr").first().locator("button",{hasText:"Başlat"}).click();await p.waitForTimeout(1500);check((await durum()).startsWith("isleniyor"),"ilk sıradaki sormadan başlar");
const kes=await p.evaluate(()=>[...document.querySelectorAll(".ofis-ust.alti .deger")].filter((d)=>d.offsetParent&&d.scrollWidth>d.clientWidth+1).map((d)=>d.textContent));check(kes.length===0,"özet kutularında kesik yazı yok "+kes);await cek("y24-sira");
// 7) aşağıdaki formda uyarı görünür, sayfa değişince hata kalkar
await p.setViewportSize({width:1366,height:600});await don("kasa");await p.locator("#kasa-masraf-kaydet").scrollIntoViewIfNeeded();await p.evaluate(()=>scrollTo(0,9999));await p.fill("#kasa-masraf-tutar","0");await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(400);
check(await gor("#mesajlar .mesaj-oge"),"aşağıdaki formda uyarı ekranda");await p.screenshot({path:E+"y24-mesaj.png"});await p.click('#panel-nav a[href="#gunsonu"]');await p.waitForTimeout(500);check((await p.locator("#mesajlar .mesaj-oge.hata").count())===0,"sayfa değişince hata kalkar");
await p.setViewportSize({width:390,height:844});await don("sira");check((await p.evaluate(()=>document.documentElement.scrollWidth))<=391,"telefonda taşma yok");await cek("y24-tel");
await p.evaluate(()=>document.getElementById("yeni-ac").click());await p.waitForTimeout(500);await cek("y24-tel-yeni");await doldur("Uzun","dokme",0,"90000");await gonder();check(await gor("#y-hata"),"telefonda uyarı görünür");
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y24-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD24 yeni müşteri ve canlı sıra (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
