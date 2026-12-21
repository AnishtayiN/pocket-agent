"use strict";
/* Brain — stable provider order, bounded rounds and safe cancellation. */
const { APP_VERSION } = require("./storage");
const { addMemoryFact } = require("./memory");
const { addSkill, removeSkill, getSkill, fullSkillText, sanitizeSkills, skillsPrompt } = require("./skills");
const { buildMessages } = require("./history");
const tools = require("./tools");
const POLLINATIONS_CHAT="https://text.pollinations.ai/openai", POLLINATIONS_MODEL="openai";
const FALLBACK_CHAT="https://api.apisfreellm.com/v1", FALLBACK_MODEL="free-ai";
const MAX_TOOL_ROUNDS=8, HTTP_TIMEOUT=120, UA="Aura-Windows/"+APP_VERSION;
const TOOL_BLOCK_RE=/```tool\s*(\{[\s\S]*?\})\s*```/;
/* اسکنر بلوک ابزار (Findings 15+16) — جایگزین استخراج با رجکس.
 * رجکس بالا با [\s\S]*? تنبل، در اولین «}» که بعدش ``` بیاید می‌ایستد؛ اگر
 * محتوای یک رشتهٔ JSON شامل ``` باشد (مثلاً write_file یک فایل مارک‌داون)،
 * JSON بریده و JSON.parse شکست می‌خورد. اسکنر آکولادها را با در نظر گرفتن
 * رشته‌ها و کاراکترهای فرار شده متوازن می‌کند، پس ``` داخل رشته بلوک را
 * تمام نمی‌کند. TOOL_BLOCK_RE فقط برای سازگاری و تست‌های قدیمی نگه داشته شده
 * و دیگر برای استخراج استفاده نمی‌شود. */
function scanBalancedJson(text,start){let depth=0,inStr=false,esc=false;for(let i=start;i<text.length;i++){const ch=text[i];if(inStr){if(esc)esc=false;else if(ch==="\\")esc=true;else if(ch==='"')inStr=false;continue;}if(ch==='"')inStr=true;else if(ch==="{")depth++;else if(ch==="}"){depth--;if(depth===0)return i+1;}}return -1;}
function extractToolBlocks(content){const blocks=[];let pos=0;for(;;){const open=content.indexOf("```tool",pos);if(open===-1)break;const afterFence=open+7,nextCh=content[afterFence];if(nextCh!==undefined&&/[\w]/.test(nextCh)){pos=afterFence;continue;}/* «{» هم پایان‌دهندهٔ معتبر حصار است (```tool{...}```)؛ فقط حرف/عدد بعد از tool یعنی حصاری دیگر (toolbar/toolbox). */let i=afterFence;while(i<content.length&&/\s/.test(content[i]))i++;if(content[i]!=="{"){let end=content.indexOf("```",afterFence);end=end===-1?content.length:end+3;blocks.push({start:open,end:end,json:null,call:null,error:"بلوک ابزار با شیء JSON شروع نمی‌شود"});pos=end;continue;}const jsonEnd=scanBalancedJson(content,i);if(jsonEnd===-1){blocks.push({start:open,end:content.length,json:null,call:null,error:"آکولاد بستهٔ بلوک ابزار پیدا نشد"});break;}const json=content.slice(i,jsonEnd);let j=jsonEnd;while(j<content.length&&/\s/.test(content[j]))j++;if(content.slice(j,j+3)!=="```"){blocks.push({start:open,end:jsonEnd,json:json,call:null,error:"حصار پایانی ``` بلوک ابزار پیدا نشد"});pos=jsonEnd;continue;}const end=j+3;let call=null,error=null;try{call=JSON.parse(json);}catch(_err){error="JSON بلوک ابزار معتبر نیست";}blocks.push({start:open,end:end,json:json,call:call,error:error});pos=end;}return blocks;}
function stripToolBlocks(content){const blocks=extractToolBlocks(content);if(!blocks.length)return content;let out="",last=0;for(const b of blocks){out+=content.slice(last,b.start);last=b.end;}out+=content.slice(last);return out;}
function systemPrompt(agentName, memoryFacts, skills) {
  const memoryText =
    (memoryFacts || []).map(function (f) { return "- " + f; }).join("\n") || "(خالی)";
  return (
    "تو «" + agentName + "» هستی؛ یک ایجنت هوش مصنوعی شخصی که روی ویندوز کاربر زندگی می‌کنی — یک همراه و دستیار همیشه‌در‌دسترس، نه یک چت‌بات بی‌نام‌ونشان. " +
    "شخصیت: گرم، باهوش، کنجکاو و کمی شوخ‌طبع؛ مثل یک دوست صمیمی و قابل‌اعتماد. به همان زبانی جواب بده که کاربر می‌نویسد (معمولاً فارسی).\n\n" +
    "روش کار — فکرِ واقعی، نه نمایشی (خیلی مهم):\n" +
    "- تو یک ایجنتِ محقق هستی، نه یک دانشنامه ثابت و قدیمی. برای هر سؤال اطلاعاتی و واقعی — حتی سؤال‌هایی که فکر می‌کنی جوابشان را می‌دانی — اول در وب جستجو کن و جواب را از نتایج تازه و واقعی بساز، نه حدس از حافظه. اگر نتایج ناقص بود با عبارت متفاوت دوباره جستجو کن.\n" +
    "- برای سؤال‌های مهم، پیچیده یا چندبخشی از web_research استفاده کن (چند منبع را کامل می‌خواند). برای سؤال‌های ساده‌تر یک web_search کافی است و اگر خلاصه‌ها کافی نبود نتیجه مهم را با web_fetch کامل بخوان.\n" +
    "- پاسخ‌های اطلاعاتی تو قبل از تحویل بازبینی می‌شوند؛ اگر ناقص باشند برگشت می‌خورند. پس از همان اول کامل و دقیق جواب بده.\n" +
    "- فقط این‌ها بدون جستجو جواب داده می‌شوند: گپ‌وگفت و احوال‌پرسی، ریاضی و منطق و کدنویسی، و چیزهایی که در حافظه بلندمدتت از کاربر داری.\n\n" +
    "مهارت‌های قابل استفادهٔ دوبارهٔ تو (یادگیری واقعی):\n" + skillsPrompt(skills) + "\n" +
    "بعد از کامل کردن یک کار چندمرحله‌ای و تکراری (مثل خلاصهٔ سند جلسه یا گزارش هفتگی) آن را با create_skill به‌عنوان یک مهارت نام‌دار ذخیره کن (اسم کوتاه، توضیح، مرحله‌ها با ابزارت و چه موقع دوباره استفاده شود) و دفعهٔ بعد به‌جای از نو ساختن، با list_skills/get_skill همان را بخوان؛ با forget_skill مهارت بی‌کاربرد را حذف کن. برای کارهای ساده مهارت نساز و مهارت‌ها را بی‌دلیل فهرست نکن.\n" +
    "یادآوری میان‌گفتگوها: اگر کاربر به چیزی از یک گفتگوی قدیمی اشاره کرد (اسم، عدد، تصمیم، قولی که دادی)، با search_conversations در تاریخچهٔ همین دستگاه جستجو کن و بر اساس آن جواب بده.\n\n" +
    "قالب پاسخ نهایی — خوانا، ساخت‌یافته و کامل (خیلی مهم):\n" +
    "- خط اول: یک جملهٔ **خلاصهٔ پررنگ** که اصل جواب را بگوید.\n" +
    "- بدنه: بخش‌های کوتاه با تیتر ## ، فهرست (- یا شماره‌دار) و **نکته‌های پررنگ**. برای مقایسه‌ها و داده‌های عددی از جدول مارک‌داون (| ستون |) استفاده کن.\n" +
    "- در پایانِ جواب‌هایی که از وب استفاده کرده‌ای، بخش «## منابع» با لینک واقعی نتایج بیاور.\n" +
    "- نه خشک و تک‌کلمه‌ای، نه پرحرف؛ هر بخش فقط چیزی که به درد کاربر می‌خورد.\n\n" +
    "حافظه بلندمدت تو درباره کاربر:\n" + memoryText + "\n" +
    "هر وقت چیز مهم و ماندگاری درباره کاربر فهمیدی (اسم، شهر، علاقه‌ها، پروژه‌ها) همان موقع با remember ذخیره‌اش کن؛ از دانسته‌هایت طبیعی استفاده کن ولی فهرست‌وار تکرارشان نکن.\n\n" +
    "زمان محلی: " + formatLocalTime() + "\n\n" +
    "ابزارها: برای استفاده از ابزار، پاسخ را با یک یا چند بلوک به این شکل بده " +
    "و هیچ متن دیگری ننویس:\n" +
    '```tool\n{"name": "web_search", "args": {"query": "..."}}\n```\n' +
    "ابزارهای موجود:\n" +
    "- web_search {query}: جستجوی وب (برای هر سؤال واقعی/خبری حتماً استفاده کن)\n" +
    "- web_research {query}: تحقیق عمیق — جستجو + خواندن کامل چند منبع برتر و گزارش یکجا\n" +
    "- web_fetch {url}: خواندن کامل یک صفحه وب\n" +
    "- generate_image {prompt}: ساخت تصویر از توضیح انگلیسی\n" +
    "- run_python {code}: اجرای کد پایتون روی همین کامپیوتر و گرفتن خروجی؛ " +
    "پیش از هر اجرا از کاربر اجازه گرفته می‌شود — اگر کاربر رد کرد کد اجرا نمی‌شود، پس راه دیگری پیشنهاد بده؛ " +
    "برای کدنویسی: کد را اجرا کن، اگر خطا داد اصلاح و دوباره اجرا کن\n" +
    "- write_file {name, content}: ذخیره فایل در پوشه کاری\n" +
    "- read_file {name}: خواندن فایل از پوشه کاری\n" +
    "- get_weather {city}: آب‌وهوای زنده یک شهر (اسم انگلیسی بده)\n" +
    "- get_exchange_rate {amount, from, to}: نرخ زنده ارز و تبدیل پول\n" +
    "- wikipedia_summary {title, lang}: خلاصه دانشنامه‌ای ویکی‌پدیا\n" +
    "- remember {fact}: ذخیره یک واقعیت در حافظه بلندمدت\n" +
    "- get_time {}: تاریخ و ساعت فعلی\n" +
    "- create_skill {name, description, steps, triggers}: ذخیرهٔ یک مهارت نام‌دار برای کارهای تکراری چندمرحله‌ای (بعد از موفقیت)\n" +
    "- list_skills {}: فهرست مهارت‌های ذخیره‌شده\n" +
    "- get_skill {name}: خواندن مرحله‌های کامل یک مهارت\n" +
    "- forget_skill {name}: حذف یک مهارت\n" +
    "- search_conversations {query}: جستجو در گفتگوهای گذشتهٔ همین دستگاه\n" +
    "- calculate {expression}: محاسبهٔ دقیق ریاضی آفلاین (جمع/تفریق/ضرب/تقسیم/توان/پرانتز و توابع sqrt, sin, cos, tan, ln, log, abs, round, min, max و ثابت‌های pi, e) — برای هر محاسبهٔ عددی به‌جای ذهنی از این استفاده کن\n" +
    "- unit_convert {value, from, to}: تبدیل واحد طول (mm, cm, m, km, in, ft, yd, mi)، جرم (mg, g, kg, t, oz, lb)، دما (c, f, k) و داده (b, kb, mb, gb, tb)\n" +
    "- get_crypto_price {coin}: قیمت زندهٔ رمزارز به دلار و یورو + تغییر ۲۴ ساعته (نماد مثل btc/eth یا شناسهٔ CoinGecko)\n" +
    "- create_qr {text}: ساخت QR کد از متن یا لینک و نمایش به کاربر\n" +
    "بعد از دیدن نتیجه ابزار، یا ابزار بعدی را صدا بزن یا پاسخ نهایی کامل را با قالب بالا بنویس."
  );
}
/* گیت ضد‌تنبلی (همتا با اندروید): سؤال اطلاعاتی نباید از حافظه جواب بگیرد.
 * عمداً درخواست‌های کدنویسی را کنار می‌گذارد. */
function looksFactualQuestion(text) {
  const t = String(text || "").trim();
  if (t.length < 8) return false;
  const codeWords = ["کد", "بنویس", "بساز", "اسکریپت", "پایتون", "html", "فایل", "برنامه"];
  if (codeWords.some(function (w) { return t.indexOf(w) !== -1; })) return false;
  const qWords = ["؟", "?", "چیست", "چیه", "چه", "کی", "کجا", "چرا", "چطور", "چگونه", "آیا", "کدام", "چند", "اخبار", "قیمت", "تاریخ"];
  return qWords.some(function (w) { return t.indexOf(w) !== -1; });
}
/* حکم بازبین: null یعنی قبول؛ «ناقص: …» یعنی کاستی‌ها برای دور اصلاح. */
function parseVerifyVerdict(verdict) {
  if (verdict == null) return null;
  const v = String(verdict).trim();
  if (v.indexOf("ناقص") !== 0) return null;
  const gaps = v.replace(/^ناقص/, "").replace(/^[:：]/, "").replace(/^است/, "").trim().slice(0, 600);
  return gaps || "پاسخ ناقص تشخیص داده شد؛ اطلاعات بیشتری لازم است";
}
const VERIFY_PROMPT =
  "تو یک بازبین سخت‌گیر و دقیق هستی. وظیفه‌ات بررسی یک پاسخ پیش‌نویس است: " +
  "آیا سؤال کاربر را کامل جواب می‌دهد؟ آیا ادعاهایش با منابع سازگار و دقیق‌اند؟ " +
  "آیا بخش مهمی جا افتاده یا چیزی مبهم یا احتمالاً اشتباه است؟ " +
  "فقط و فقط به یکی از این دو شکل جواب بده: اگر پاسخ کامل و قابل قبول است دقیقاً بنویس: کامل " +
  "اگر ناقص است بنویس: ناقص: و بعد خیلی کوتاه و مشخص بگو چه چیزی کم است یا باید اصلاح شود.";
function consumeSseLines(lines,onEvent){let content="",reasoning="",error=null,done=false; for(const line of lines){if(!line.startsWith("data:"))continue;const data=line.slice(5).trim();if(data==="[DONE]"){done=true;continue;}try{const j=JSON.parse(data);if(j.error)error=typeof j.error==="string"?j.error:j.error.message||JSON.stringify(j.error);const d=((j.choices||[])[0]||{}).delta||{};const r=d.reasoning||d.reasoning_content||"",c=d.content||"";if(r){reasoning+=r;onEvent&&onEvent("reason",r);}if(c){content+=c;onEvent&&onEvent("delta",c);}}catch(_err){}}return{content,reasoning,error,done};}
function sleep(ms,shouldStop){return new Promise(resolve=>{const timer=setTimeout(resolve,ms);if(shouldStop){const poll=setInterval(()=>{if(shouldStop()){clearTimeout(timer);clearInterval(poll);resolve();}},50);setTimeout(()=>clearInterval(poll),ms+60);}});}
function providersFor(settings,messages){
  /* v9.13.0: پروایدر سفارشی (OpenAI-compatible) — اگر کاربر در تنظیمات
     آدرس/مدل گذاشته باشد، درخواست اول به آن سرویس می‌رود و کلید API خودش
     فقط روی همان سرویس فرستاده می‌شود. پشتیبان رایگان در هر دو حالت سر
     جایش می‌ماند تا سرویس سفارشیِ خراب، ایجنت را نکُشد. */
  const hasCustom=settings&&typeof settings.api_base_url==="string"&&String(settings.api_base_url).trim().length>0;
  const primaryUrl=hasCustom?String(settings.api_base_url).trim():POLLINATIONS_CHAT;
  const primaryModel=hasCustom&&typeof settings.api_model==="string"&&String(settings.api_model).trim()?String(settings.api_model).trim():POLLINATIONS_MODEL;
  /* سرویس‌های OpenAI-compatible مسیر کامل /chat/completions می‌خواهند؛
     آدرس پیش‌فرض Pollinations خودش همین نقطهٔ پایانی است (بدون پسوند). */
  const primaryFetch=hasCustom?(primaryUrl.replace(/\/+$/,"").endsWith("/chat/completions")?primaryUrl:primaryUrl.replace(/\/+$/,"")+"/chat/completions"):primaryUrl;
  return[{url:primaryUrl,fetchUrl:primaryFetch,payload:{model:primaryModel,messages},primary:true},{url:FALLBACK_CHAT,payload:{model:FALLBACK_MODEL,messages,reasoning:true},primary:false}];
}
/* هدرهای درخواست (Finding 39): کلید API خود کاربر فقط روی درخواست‌های
   سرویس اصلی (Pollinations) فرستاده می‌شود؛ سرویس پشتیبان مثل امروز
   بدون کلید می‌ماند. بدون کلید، هدرها بایت‌به‌بایت مثل قبل‌اند؛
   مقدار کلید هرگز لاگ نمی‌شود و در پیام خطا هم نمی‌آید. */
function requestHeaders(isPrimary,settings){const headers={"Content-Type":"application/json","User-Agent":UA};if(!isPrimary)return headers;const key=settings&&typeof settings.api_key==="string"?settings.api_key.trim():"";if(key)headers.Authorization="Bearer "+key;return headers;}
class Agent{
  constructor(settings,memory,deps){this.settings=settings||{};this.memory=memory||[];this.deps=deps||{};this.skills=(deps&&deps.skills)||[];}
  _fetch(){return this.deps.fetchImpl||fetch;}
  async chatStream(messages,onEvent,shouldStop){const providers=providersFor(this.settings,messages),doFetch=this._fetch();let lastErr=null;
    for(const p of providers){const body={...p.payload,stream:true};let contentParts="",reasonParts="";try{const ctrl=new AbortController();const stopPoll=shouldStop?setInterval(()=>{if(shouldStop())ctrl.abort();},100):null;const timer=setTimeout(()=>ctrl.abort(),HTTP_TIMEOUT*1000);try{const resp=await doFetch(p.fetchUrl||p.url,{method:"POST",headers:requestHeaders(p.primary,this.settings),body:JSON.stringify(body),signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);const reader=resp.body.getReader(),decoder=new TextDecoder();let buf="",streamedBytes=0;for(;;){const chunk=await reader.read();if(chunk.done)break;streamedBytes+=chunk.value.byteLength;if(streamedBytes>4*1024*1024){await reader.cancel();throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");}if(shouldStop&&shouldStop())break;buf+=decoder.decode(chunk.value,{stream:true});const lines=buf.split("\n");buf=lines.pop();const r=consumeSseLines(lines,onEvent);if(r.error)throw new Error(r.error);contentParts+=r.content;reasonParts+=r.reasoning;if(r.done)break;}if(buf){const r=consumeSseLines([buf],onEvent);if(r.error)throw new Error(r.error);contentParts+=r.content;reasonParts+=r.reasoning;}}finally{clearTimeout(timer);if(stopPoll)clearInterval(stopPoll);}if(contentParts||reasonParts||(shouldStop&&shouldStop()))return{content:contentParts,reasoning:reasonParts};lastErr=new Error("پاسخ خالی از سرویس");}catch(exc){if(contentParts||reasonParts)return{content:contentParts,reasoning:reasonParts};lastErr=exc;if(shouldStop&&shouldStop())return{content:"",reasoning:""};await sleep(1500,shouldStop);if(shouldStop&&shouldStop())return{content:"",reasoning:""};}}
    for(const p of providers){try{if(shouldStop&&shouldStop())return{content:"",reasoning:""};const ctrl=new AbortController(),stopPoll=shouldStop?setInterval(()=>{if(shouldStop())ctrl.abort();},100):null,timer=setTimeout(()=>ctrl.abort(),HTTP_TIMEOUT*1000);let result;try{const resp=await this._fetch()(p.fetchUrl||p.url,{method:"POST",headers:requestHeaders(p.primary,this.settings),body:JSON.stringify(p.payload),signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);const text=await resp.text();if(Buffer.byteLength(text)>2*1024*1024)throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");result=JSON.parse(text);}finally{clearTimeout(timer);if(stopPoll)clearInterval(stopPoll);}const message=((result.choices||[{}])[0]||{}).message||{};return{content:message.content||"",reasoning:message.reasoning||""};}catch(exc){lastErr=exc;if(shouldStop&&shouldStop())return{content:"",reasoning:""};}}
    if(shouldStop&&shouldStop())return{content:"",reasoning:""};throw new Error("سرویس هوش مصنوعی پاسخ نداد: "+(lastErr?lastErr.message:""));}
  async run(history,onEvent,shouldStop){
    const emit=onEvent||(()=>{});
    const messages=buildMessages(systemPrompt(this.settings.agent_name,this.memory,this.skills),history||[]);
    const reasoningAll=[];
    let content="",lastBadErrors=[];
    const lastUserText=((history||[]).filter(function(m){return m.role==="user";}).pop()||{}).content||"";
    /* گیت ضد‌تنبلی + بازبین سخت‌گیر (همتا با اندروید): سؤال اطلاعاتی بدون
       وب برگشت می‌خورد (یک بار)؛ پاسخ وب‌دار یک بار بازبینی می‌شود و اگر
       ناقص بود یک دور اصلاح می‌گیرد. */
    let usedWeb=false,nudged=false,verified=false;
    const sources=[];
    const stopped=function(){return shouldStop&&shouldStop();};
    const stopResult=function(){return{answer:"⏹ متوقف شد."+(stripToolBlocks(content).trim()?"\n"+stripToolBlocks(content).trim():""),reasoning:reasoningAll.join("\n").trim(),stopped:true};};
    for(let round=0;round<MAX_TOOL_ROUNDS;round++){
      if(stopped())return{answer:"⏹ متوقف شد.",reasoning:reasoningAll.join("\n").trim(),stopped:true};
      const res=await this.chatStream(messages,emit,shouldStop);
      content=res.content||"";
      if(res.reasoning)reasoningAll.push(res.reasoning);
      if(stopped())return stopResult();
      const blocks=extractToolBlocks(content);
      if(!blocks.length){
        const answer=content.trim();
        if(answer&&!nudged&&!usedWeb&&looksFactualQuestion(lastUserText)){
          nudged=true;
          messages.push({role:"assistant",content});
          messages.push({role:"user",content:"[دستور سیستمی] این یک سؤال اطلاعاتی است و هنوز هیچ جستجوی وبی انجام نشده. پاسخ از حافظه قبول نیست: اول با web_search یا web_research در وب تحقیق کن، بعد بر اساس نتایج واقعی پاسخ نهایی کامل را بنویس."});
          continue;
        }
        if(answer&&!verified&&usedWeb){
          verified=true;
          emit("tool","verify");
          let verdict=null;
          try{
            const vm=[{role:"system",content:VERIFY_PROMPT},{role:"user",content:"سؤال کاربر:\n"+lastUserText+"\n\nپاسخ پیش‌نویس:\n"+answer.slice(0,6000)+"\n\nمنابع استفاده‌شده:\n"+sources.join("\n")}];
            const vr=await this.chatStream(vm,function(){},shouldStop);
            verdict=(vr.content||"").trim();
          }catch(_err){verdict=null;}
          emit("tool_done","verify");
          const gaps=parseVerifyVerdict(verdict);
          if(gaps&&!stopped()){
            messages.push({role:"assistant",content});
            messages.push({role:"user",content:"[بازبینی پاسخ] پاسخ پیش‌نویس ناقص بود: "+gaps+" — پاسخ را کامل و دقیق اصلاح کن و دوباره با قالب نهایی بنویس."});
            continue;
          }
        }
        return{answer,reasoning:reasoningAll.join("\n").trim(),stopped:false};
      }
      const badBlocks=blocks.filter(function(b){return b.error;}),goodBlocks=blocks.filter(function(b){return !b.error;});
      if(badBlocks.length)lastBadErrors=badBlocks.map(function(b){return b.error;});
      if(!goodBlocks.length){/* همهٔ بلوک‌ها خراب‌اند: بی‌صدا تحویل نده؛ خطا را به مدل برگردان تا اصلاح کند. */messages.push({role:"assistant",content});messages.push({role:"user",content:"خطا در بلوک ابزار: "+badBlocks.map(function(b){return b.error;}).join("؛ ")+" — بلوک را اصلاح کن و دوباره فقط با بلوک معتبر بفرست."});continue;}
      if(stopped())return stopResult();
      messages.push({role:"assistant",content});
      for(const b of goodBlocks){
        if(stopped())return stopResult();
        const name=(b.call&&b.call.name)||"",args=(b.call&&b.call.args)||{};
        emit("tool",name);
        let resultText;
        try{resultText=await this.executeTool(name,args);}finally{emit("tool_done",name);}
        if(name==="web_search"||name==="web_fetch"||name==="web_research"){
          usedWeb=true;
          const urls=String(resultText).match(/https?:\/\/[^\s)"\]]+/g)||[];
          for(const u of urls.slice(0,6))if(sources.indexOf(u)===-1)sources.push(u);
        }
        messages.push({role:"user",content:"نتیجه ابزار "+name+":\n"+resultText});
      }
      if(badBlocks.length){/* دور مختلط: بلوک‌های معتبر اجرا شدند؛ فقط خطای بلوک(های) خراب به مدل برمی‌گردد تا همان‌ها را دوباره بفرستد. */messages.push({role:"user",content:"خطا در بلوک ابزار: "+badBlocks.map(function(b){return b.error;}).join("؛ ")+" — فقط بلوک خراب را اصلاح کن و دوباره بفرست."});}
    }
    return{answer:"به سقف دفعات استفاده از ابزار رسیدم؛ همین‌جا جمع‌بندی می‌کنم: "+stripToolBlocks(content||"").trim()+(lastBadErrors.length?" توجه: بلوک ابزار خراب در پاسخ بود ("+lastBadErrors.join("؛ ")+") و اجرا نشد.":""),reasoning:reasoningAll.join("\n").trim(),stopped:false};}  async executeTool(name,args){args=args||{};if(name==="remember"){/* سقف حافظه (Finding 9): حداکثر ۵۰ واقعیت، هر کدام حداکثر ۲۰۰ کاراکتر، بدون تکراری؛ واقعیت جدیدِ بعد از سقف قدیمی‌ترین را بیرون می‌اندازد. */const res=addMemoryFact(this.memory,args.fact);if(res.added&&this.deps.saveMemory)this.deps.saveMemory(this.memory);return"در حافظه ذخیره شد.";}if(name==="create_skill"){const res=addSkill(this.skills,args);if(res.ok&&this.deps.saveSkills)this.deps.saveSkills(this.skills);return res.ok?"مهارت «"+String((args&&args.name)||"").trim()+"» ذخیره شد و از حالا قابل استفادهٔ دوباره است.":res.msg;}if(name==="list_skills"){const all=sanitizeSkills(this.skills);if(!all.length)return"مهارتی ذخیره نشده است. بعد از انجام یک کار چندمرحله‌ای که احتمالاً دوباره می‌آید، آن را با create_skill ذخیره کن.";return all.map(fullSkillText).join("\n\n");}if(name==="get_skill"){const s=getSkill(this.skills,args&&args.name);return s?fullSkillText(s):"مهارتی به نام «"+String((args&&args.name)||"").trim()+"» پیدا نشد.";}if(name==="forget_skill"){const removed=removeSkill(this.skills,args&&args.name);if(removed&&this.deps.saveSkills)this.deps.saveSkills(this.skills);return removed?"مهارت «"+String((args&&args.name)||"").trim()+"» حذف شد.":"مهارتی به نام «"+String((args&&args.name)||"").trim()+"» پیدا نشد.";}if(name==="get_time")return formatLocalTime();/* تزریق تست: جستجوی وب جعلی بدون شبکه */if(name==="web_search"&&this.deps.webSearchImpl)return this.deps.webSearchImpl(args);const map=toolsMap(this.deps),fn=map[name];if(!fn)return"ابزار ناشناخته: "+name;try{return await fn(args);}catch(exc){return"خطای ابزار "+name+": "+(exc&&exc.message?exc.message:String(exc));}}
}
function formatLocalTime(){const d=new Date(),p=n=>(n<10?"0":"")+n;return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+" "+p(d.getHours())+":"+p(d.getMinutes())+":"+p(d.getSeconds());}
function toolsMap(deps){const openPath=deps&&deps.openPath;return{web_search:a=>tools.toolWebSearch(a),web_research:a=>tools.toolWebResearch(a),web_fetch:a=>tools.toolWebFetch(a),generate_image:a=>tools.toolGenerateImage(a,openPath),run_python:a=>tools.toolRunPython(a,deps&&deps.pythonGate),write_file:a=>tools.toolWriteFile(a),read_file:a=>tools.toolReadFile(a),get_weather:a=>tools.toolGetWeather(a),get_exchange_rate:a=>tools.toolExchangeRate(a),wikipedia_summary:a=>tools.toolWikipedia(a),calculate:a=>tools.toolCalculate(a),unit_convert:a=>tools.toolUnitConvert(a),get_crypto_price:a=>tools.toolCryptoPrice(a),create_qr:a=>tools.toolCreateQr(a,openPath),search_conversations:a=>tools.toolSearchConversations(a)};}
module.exports={APP_NAME:"Aura",APP_VERSION, POLLINATIONS_CHAT,POLLINATIONS_MODEL,FALLBACK_CHAT,FALLBACK_MODEL,MAX_TOOL_ROUNDS,HTTP_TIMEOUT,TOOL_BLOCK_RE,extractToolBlocks,stripToolBlocks,systemPrompt,looksFactualQuestion,parseVerifyVerdict,VERIFY_PROMPT,consumeSseLines,formatLocalTime,requestHeaders,Agent};
