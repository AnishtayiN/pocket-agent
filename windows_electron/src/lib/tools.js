"use strict";
const fs=require("fs"),path=require("path");
const {workspaceDir,APP_VERSION,loadJson}=require("./storage");
const UA="Aura-Windows/"+APP_VERSION;
async function readResponseTextLimited(response,maxBytes){const limit=maxBytes||2*1024*1024,declared=Number(response.headers&&response.headers.get("content-length"));if(Number.isFinite(declared)&&declared>limit)throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");if(!response.body||!response.body.getReader){const text=await response.text();if(Buffer.byteLength(text)>limit)throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");return text;}const reader=response.body.getReader(),chunks=[];let total=0;try{for(;;){const part=await reader.read();if(part.done)break;total+=part.value.byteLength;if(total>limit){await reader.cancel();throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");}chunks.push(Buffer.from(part.value));}}finally{try{reader.releaseLock();}catch(_err){}}return Buffer.concat(chunks,total).toString("utf8");}
async function httpJson(url,payload,timeoutMs,headers){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs||120000);try{const resp=await fetch(url,{method:"POST",headers:Object.assign({"Content-Type":"application/json","User-Agent":UA},headers||{}),body:JSON.stringify(payload),signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);return JSON.parse(await readResponseTextLimited(resp));}finally{clearTimeout(timer);}}
const KEENABLE_HEADERS={"X-Keenable-Title":"Aura"};
async function httpGetBytes(url,timeoutMs){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs||120000);try{const resp=await fetch(url,{headers:{"User-Agent":UA},signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);if(Number(resp.headers&&resp.headers.get("content-length"))>20*1024*1024)throw new Error("فایل تصویر بیش از اندازه بزرگ است");const raw=Buffer.from(await resp.arrayBuffer());if(raw.length>20*1024*1024)throw new Error("فایل تصویر بیش از اندازه بزرگ است");return raw;}finally{clearTimeout(timer);}}
async function httpGetJson(url,timeoutMs){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs||120000);try{const resp=await fetch(url,{headers:{"User-Agent":UA},signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);return JSON.parse(await readResponseTextLimited(resp));}finally{clearTimeout(timer);}}
function clip(s,n){s=s||"";return s.length>n?s.slice(0,n):s;}
async function toolWebSearch(a){const q=(a.query||"").toString().trim();if(!q)return"خطا: query خالی است";const r=await httpJson("https://api.keenable.ai/v1/search/public",{query:q,max_results:6},120000,KEENABLE_HEADERS),items=r.results||r.data||[];if(!items.length)return"نتیجه‌ای پیدا نشد.";return clip(items.slice(0,6).map((x,i)=>(i+1)+". "+(x.title||"")+"\n"+(x.url||"")+"\n"+clip(x.snippet||x.content||"",400)+" "+(x.published_date||x.date||"")).join("\n\n"),9000);}
async function toolWebFetch(a){const url=(a.url||"").toString().trim();if(!url)return"خطا: url خالی است";const r=await httpJson("https://api.keenable.ai/v1/fetch/public",{urls:[url]},120000,KEENABLE_HEADERS),pages=r.results||r.data||[];return pages.length?clip(pages[0].content||pages[0].text||"",12000):"محتوای صفحه خوانده نشد.";}
/* تحقیق عمیق وب (همتا با web_research اندروید): جستجو + خواندن کامل سه
   منبع برتر در یک درخواست، تا مدل برای سؤال‌های مهم چند منبع واقعی داشته
   باشد نه فقط خلاصهٔ نتایج. هر منبع جداگانه بریده می‌شود تا گزارش یکجا
   از سقف نتیجهٔ ابزار بیرون نزند. */
async function toolWebResearch(a){const q=(a.query||"").toString().trim();if(!q)return"خطا: query خالی است";const r=await httpJson("https://api.keenable.ai/v1/search/public",{query:q,max_results:6},120000,KEENABLE_HEADERS),items=r.results||r.data||[];if(!items.length)return"نتیجه‌ای پیدا نشد.";const top=items.slice(0,6);let pages=[];const urls=top.map(x=>x.url).filter(Boolean).slice(0,3);if(urls.length){try{const fr=await httpJson("https://api.keenable.ai/v1/fetch/public",{urls:urls},120000,KEENABLE_HEADERS);pages=fr.results||fr.data||[];}catch(_err){pages=[];}}const parts=top.map((x,i)=>{const page=pages.find(pg=>pg.url===x.url)||pages[i];const full=page?clip(page.content||page.text||"",3500):"";return"منبع "+(i+1)+": "+(x.title||"")+"\n"+(x.url||"")+"\n"+(full||clip(x.snippet||x.content||"",400));});return clip("تحقیق دربارهٔ «"+q+"» — "+top.length+" نتیجه، "+pages.length+" منبع کامل خوانده شد:\n\n"+parts.join("\n\n"),14000);}
async function toolGenerateImage(a,openPath){const prompt=(a.prompt||"").toString().trim();if(!prompt)return"خطا: prompt خالی است";const raw=await httpGetBytes("https://image.pollinations.ai/prompt/"+encodeURIComponent(prompt)+"?width=1024&height=1024&nologo=true",180000),folder=path.join(workspaceDir(),"images");if(!fs.existsSync(folder))fs.mkdirSync(folder,{recursive:true});const p=path.join(folder,"img_"+Date.now()+".png");fs.writeFileSync(p,raw);try{if(openPath)await openPath(p);}catch(_err){}return"تصویر ساخته و باز شد: "+p;}
/* نتیجهٔ جست‌وجوی مفسر پایتون کش می‌شود: spawnSync تا ۱۵ ثانیه فرایند اصلی
   را قفل می‌کرد و با هر اجرای دوباره تکرار می‌شد. «پیدا نشد» کش نمی‌شود تا
   اگر کاربر بعداً پایتون را نصب کرد، اجرای بعدی دوباره بگردد.
   v9.12.0: اولویت با درایور رسمی «py -3» است (سخت‌تر برای جعل از
   «python»ٔ بی‌نشانهٔ PATH)، و مفسری که به پوشهٔ خود اپ یا فضای کاری
   نزدیک باشد رد می‌شود — پایتونی که کنار Aura.exe یا در workspace گذاشته
   شده باشد یک جعل PATH است، نه پایتون واقعی کاربر. */
let cachedPython;
let cachedPythonExe = "";
function findPython(){
  if(cachedPython)return cachedPython;
  const {spawnSync}=require("child_process");
  const appRoot=path.resolve(__dirname,"..","..");
  const ws=workspaceDir();
  function suspicious(abs){
    const p=String(abs||"").toLowerCase();
    return p.length>0&&(p.startsWith(appRoot.toLowerCase())||p.startsWith(ws.toLowerCase()));
  }
  const candidates=[
    {cmd:"py",args:["-3","-c","import sys;print(sys.executable)"]},
    {cmd:"python3",args:["-c","import sys;print(sys.executable)"]},
    {cmd:"python",args:["-c","import sys;print(sys.executable)"]},
  ];
  for(const c of candidates){
    let r;
    try{ r=spawnSync(c.cmd,c.args,{timeout:15000,windowsHide:true,encoding:"utf8"}); }
    catch(_err){ continue; }
    if(!r.error&&r.status===0){
      const resolved=(r.stdout||"").toString().trim().split(/\r?\n/)[0];
      if(suspicious(resolved))continue;
      cachedPython=c.cmd==="py"?["py","-3"]:[c.cmd];
      cachedPythonExe=resolved;
      return cachedPython;
    }
  }
  return null;
}
const PYTHON_MAX_CHARS=200000;
async function toolRunPython(a,gate){const code=(a.code||"").toString();if(!code.trim())return"خطا: code خالی است";if(code.length>PYTHON_MAX_CHARS)return"خطا: کد بیش از اندازه بلند است (حداکثر ۲۰۰٬۰۰۰ نویسه)";let allowed=false;try{allowed=gate?await gate.requestRun(code):false;}catch(_e){allowed=false;}if(!allowed)return"کاربر اجرای کد را رد کرد.";const py=findPython();if(!py)return"خطا در اجرا: پایتون روی این سیستم پیدا نشد؛ Python 3 را نصب کنید.";const {spawn}=require("child_process"),folder=workspaceDir(),codePath=path.join(folder,"run_"+Date.now()+".py");fs.writeFileSync(codePath,code,"utf8");return await new Promise(resolve=>{const proc=spawn(py[0],py.slice(1).concat([codePath]),{cwd:folder,windowsHide:true,stdio:["ignore","pipe","pipe"]});let out="",finished=false;const timer=setTimeout(()=>{if(!finished){finished=true;try{proc.kill();}catch(_e){}resolve("خطا: اجرای کد بیش از ۳۰ ثانیه طول کشید و متوقف شد.");}},30000);proc.stdout.on("data",d=>out+=d.toString("utf8"));proc.stderr.on("data",d=>out+=d.toString("utf8"));proc.on("error",exc=>{if(finished)return;finished=true;clearTimeout(timer);resolve("خطا در اجرا: "+exc.message);});proc.on("close",rc=>{if(finished)return;finished=true;clearTimeout(timer);let output=out.trim();if(output.length>6000)output=output.slice(0,6000)+"\n…(بریده شد)";if(!output)output=rc===0?"(بدون خروجی) — کد با موفقیت اجرا شد":"(بدون خروجی)";resolve("خروجی اجرا (کد بازگشت "+(rc||0)+"):\n"+output);});});}
/* سقف اندازهٔ فایل‌های فضای کاری: نوشتنِ بی‌سقف، دیسک کاربر را پر می‌کند
   و خواندنِ کلِ فایل پیش از بریدن به ۱۲٬۰۰۰ نویسه، فرایند اصلی را با یک
   فایل چندگیگابایتی قفل می‌کند. */
const WRITE_MAX_CHARS=5*1024*1024,READ_MAX_BYTES=2*1024*1024;
async function toolWriteFile(a){const requested=(a.name||"").toString().trim(),name=path.basename(requested),content=a.content;if(!name||name!==requested||name==="."||name===".."||/[\\/:]/.test(name)||content==null)return"خطا: name یا content خالی است";const text=String(content);if(text.length>WRITE_MAX_CHARS)return"خطا: محتوا بیش از اندازه بزرگ است (حداکثر ۵ مگابایت)";const p=path.join(workspaceDir(),name);fs.writeFileSync(p,text,"utf8");return"فایل ذخیره شد: "+p+" ("+text.length+" نویسه)";}
async function toolReadFile(a){const requested=(a.name||"").toString().trim(),name=path.basename(requested);if(!name||name!==requested||name==="."||name===".."||/[\\/:]/.test(name))return"خطا: نام فایل باید فقط یک نام ساده در پوشهٔ کاری باشد";const p=path.join(workspaceDir(),name);try{if(fs.statSync(p).size>READ_MAX_BYTES)return"خطا: فایل بزرگ‌تر از ۲ مگابایت است و خوانده نمی‌شود";return clip(fs.readFileSync(p,"utf8"),12000);}catch(exc){return"خطا در خواندن فایل: "+exc.message;}}
async function toolGetWeather(a){const city=(a.city||"").toString().trim();if(!city)return"خطا: city خالی است";const r=await httpGetJson("https://wttr.in/"+encodeURIComponent(city)+"?format=j1",60000),c=(r.current_condition||[{}])[0],desc=c.lang_fa&&c.lang_fa[0]?c.lang_fa[0].value||"":((c.weatherDesc||[{}])[0].value||""),today=(r.weather||[{}])[0];return"آب‌وهوای "+city+":\nوضعیت: "+desc+"\nدما: "+(c.temp_C||"")+"°C (حس واقعی "+(c.FeelsLikeC||"")+"°C)\nرطوبت: "+(c.humidity||"")+"%\nباد: "+(c.windspeedKmph||"")+" کیلومتر/ساعت\nامروز: کمینه "+(today.mintempC||"")+" و بیشینه "+(today.maxtempC||"")+" درجه";}
async function toolExchangeRate(a){const src=((a.from||"").toString().trim()||"USD").toUpperCase(),dst=((a.to||"").toString().trim()||"IRR").toUpperCase(),amount=(a.amount||"1").toString();if(!/^\d+(\.\d+)?$/.test(amount))return"خطا: amount باید عدد باشد";const r=await httpGetJson("https://open.er-api.com/v6/latest/"+encodeURIComponent(src),60000);if(r.result!=="success")return"نرخ ارز در دسترس نیست";const rate=(r.rates||{})[dst];if(!rate)return"ارز «"+dst+"» در فهرست نرخ‌ها نیست";return"نرخ زنده: هر 1 "+src+" = "+rate+" "+dst+"\nتبدیل: "+amount+" "+src+" = "+(parseFloat(amount)*parseFloat(rate))+" "+dst;}
/* کد زبان ویکی‌پدیا مستقیماً در بخش میزبانِ نشانی می‌نشیند، پس بدون
   اعتبارسنجی، مقداری مثل «evil.example/x?» درخواست را به میزبان دلخواه
   مهاجم می‌برد (و پاسخِ تحت کنترل او را وارد گفتگو می‌کند). فقط کدهای
   واقعی زبان/گونهٔ ویکی‌پدیا پذیرفته می‌شوند. */
const WIKI_LANG_RE=/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;
async function toolWikipedia(a){const title=(a.title||"").toString().trim(),lang=((a.lang||"fa").toString().trim()||"fa").toLowerCase();if(!title)return"خطا: title خالی است";if(!WIKI_LANG_RE.test(lang))return"خطا: کد زبان «"+lang+"» معتبر نیست (نمونهٔ درست: fa، en، ar، zh-yue)";const r=await httpGetJson("https://"+lang+".wikipedia.org/api/rest_v1/page/summary/"+encodeURIComponent(title.replace(/ /g,"_")),60000),extract=(r.extract||"").trim();return extract?clip((r.title||title)+"\n"+extract,6000):"خلاصه‌ای برای «"+title+"» پیدا نشد";}
/* ---------- ابزارهای v9.6.0 ---------- */
const {calculateExpression,convertUnit}=require("./mathx");
async function toolCalculate(a){return calculateExpression(a.expression);}
async function toolUnitConvert(a){return convertUnit(a.value,a.from,a.to);}
/* نمادهای رایج → شناسهٔ CoinGecko؛ هر مقدار دیگری عیناً به‌عنوان id فرستاده می‌شود. */
const CRYPTO_IDS={btc:"bitcoin",eth:"ethereum",usdt:"tether",bnb:"binancecoin",sol:"solana",xrp:"ripple",usdc:"usd-coin",ada:"cardano",doge:"dogecoin",trx:"tron",ton:"the-open-network",ltc:"litecoin",dot:"polkadot",shib:"shiba-inu",avax:"avalanche-2",link:"chainlink",atom:"cosmos",matic:"matic-network",uni:"uniswap",bch:"bitcoin-cash",xlm:"stellar",etc:"ethereum-classic"};
async function toolCryptoPrice(a){const raw=(a.coin||"").toString().trim().toLowerCase();if(!raw)return"خطا: coin خالی است (نماد مثل btc یا شناسهٔ CoinGecko مثل bitcoin)";const id=CRYPTO_IDS[raw]||raw;const r=await httpGetJson("https://api.coingecko.com/api/v3/simple/price?ids="+encodeURIComponent(id)+"&vs_currencies=usd,eur&include_24hr_change=true&include_market_cap=true",60000);const c=r[id];if(!c)return"رمزارز «"+raw+"» پیدا نشد؛ نماد رایج (btc, eth, …) یا شناسهٔ CoinGecko را امتحان کن";const usd=c.usd,eur=c.eur,ch=c.usd_24h_change,cap=c.usd_market_cap;const lines=["قیمت زندهٔ "+id+" (CoinGecko):"];if(usd!=null)lines.push("دلار: "+formatCryptoPrice(usd)+" USD");if(eur!=null)lines.push("یورو: "+formatCryptoPrice(eur)+" EUR");if(ch!=null)lines.push("تغییر ۲۴ ساعت: "+(ch>=0?"+":"")+ch.toFixed(2)+"%");if(cap!=null)lines.push("ارزش بازار: "+Math.round(cap).toLocaleString("en-US")+" USD");return lines.join("\n");}
/* قیمت رمزارز: بزرگ‌تر از ۱ با جداکنندهٔ هزارگان و ۲ رقم اعشار؛ کوچک‌تر با ۸ رقم (عین اندروید). */
function formatCryptoPrice(v){return Math.abs(v)>=1?v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):v.toFixed(8).replace(/0+$/,"").replace(/\.$/,"");}
async function toolCreateQr(a,openPath){const text=(a.text||"").toString();if(!text.trim())return"خطا: text خالی است";const raw=await httpGetBytes("https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=16&data="+encodeURIComponent(text),60000);const folder=path.join(workspaceDir(),"images");if(!fs.existsSync(folder))fs.mkdirSync(folder,{recursive:true});const p=path.join(folder,"qr_"+Date.now()+".png");fs.writeFileSync(p,raw);try{if(openPath)await openPath(p);}catch(_err){}return"QR کد ساخته و باز شد: "+p+" (محتوا: "+clip(text,120)+")";}
/* جستجوی میان‌گفتگویی (v9.13.0، همتا با search_conversations اندروید):
   جستجوی کلمه‌ای در history.json همین دستگاه، جدیدترین‌ها اول، حداکثر ۸
   نتیجه و هر پیام تا ۳۰۰ نویسه. به ایجنت اجازه می‌دهد چیزی از گفتگوهای
   قدیمی (اسم، عدد، تصمیم، قول) را به‌یاد بیاورد — یادآوری بین نشست‌ها. */
async function toolSearchConversations(a){
  const q=(a.query||"").toString().trim();if(q.length<3)return"عبارت جستجو حداقل ۳ نویسه بنویس";
  const needle=q.toLowerCase(),history=loadJson("history.json",[]);if(!Array.isArray(history)||!history.length)return"تاریخچه‌ای برای جستجو نیست";
  const hits=[];
  for(let i=history.length-1;i>=0&&hits.length<8;i--){
    const m=history[i];if(!m||(m.role!=="user"&&m.role!=="assistant"))continue;
    const text=String(m.content||"");if(!text.trim())continue;
    if(text.toLowerCase().indexOf(needle)!==-1)hits.push("["+(m.role==="user"?"کاربر":"ایجنت")+"]: "+clip(text.replace(/\s+/g," ").trim(),300));
  }
  if(!hits.length)return"نتیجه‌ای در گفتگوهای گذشته برای «"+q+"» پیدا نشد";
  return hits.map(function(h,i){return (i+1)+". "+h;}).join("\n");
}
module.exports={UA,httpJson,httpGetBytes,readResponseTextLimited,httpGetJson,toolWebSearch,toolWebResearch,toolWebFetch,toolGenerateImage,toolRunPython,toolWriteFile,toolReadFile,toolGetWeather,toolExchangeRate,toolWikipedia,toolCalculate,toolUnitConvert,toolCryptoPrice,toolCreateQr,toolSearchConversations,formatCryptoPrice,CRYPTO_IDS};
