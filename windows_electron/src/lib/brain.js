"use strict";
/* Brain — stable provider order, bounded rounds and safe cancellation. */
const { APP_VERSION } = require("./storage");
const { addMemoryFact } = require("./memory");
const { buildMessages } = require("./history");
const tools = require("./tools");
const POLLINATIONS_CHAT="https://text.pollinations.ai/openai", POLLINATIONS_MODEL="openai";
const FALLBACK_CHAT="https://api.apisfreellm.com/v1", FALLBACK_MODEL="free-ai";
const MAX_TOOL_ROUNDS=8, HTTP_TIMEOUT=120, UA="Aura-Windows/"+APP_VERSION;
const TOOL_BLOCK_RE=/```tool\s*(\{[\s\S]*?\})\s*```/;
function systemPrompt(agentName, memoryFacts) {
  const memoryText =
    (memoryFacts || []).map(function (f) { return "- " + f; }).join("\n") || "(خالی)";
  return (
    "تو «" + agentName + "» هستی، یک ایجنت هوشمند فارسی‌زبان روی ویندوز کاربر. " +
    "دقیق، کامل و صادق جواب بده؛ اگر چیزی را نمی‌دانی، از ابزارها استفاده کن " +
    "و هرگز اطلاعات ساختگی (عدد، تاریخ، لینک) نساز.\n\n" +
    "حافظه بلندمدت تو درباره کاربر:\n" + memoryText + "\n\n" +
    "زمان محلی: " + formatLocalTime() + "\n\n" +
    "ابزارها: برای استفاده از ابزار، پاسخ را فقط با یک بلوک به این شکل بده " +
    "و هیچ متن دیگری ننویس:\n" +
    '```tool\n{"name": "web_search", "args": {"query": "..."}}\n```\n' +
    "ابزارهای موجود:\n" +
    "- web_search {query}: جستجوی وب (برای هر سؤال واقعی/خبری حتماً استفاده کن)\n" +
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
    "بعد از دیدن نتیجه ابزار، یا ابزار بعدی را صدا بزن یا پاسخ نهایی کامل را بنویس."
  );
}
function consumeSseLines(lines,onEvent){let content="",reasoning="",error=null,done=false; for(const line of lines){if(!line.startsWith("data:"))continue;const data=line.slice(5).trim();if(data==="[DONE]"){done=true;continue;}try{const j=JSON.parse(data);if(j.error)error=typeof j.error==="string"?j.error:j.error.message||JSON.stringify(j.error);const d=((j.choices||[])[0]||{}).delta||{};const r=d.reasoning||d.reasoning_content||"",c=d.content||"";if(r){reasoning+=r;onEvent&&onEvent("reason",r);}if(c){content+=c;onEvent&&onEvent("delta",c);}}catch(_err){}}return{content,reasoning,error,done};}
function sleep(ms,shouldStop){return new Promise(resolve=>{const timer=setTimeout(resolve,ms);if(shouldStop){const poll=setInterval(()=>{if(shouldStop()){clearTimeout(timer);clearInterval(poll);resolve();}},50);setTimeout(()=>clearInterval(poll),ms+60);}});}
function providersFor(messages){return[{url:POLLINATIONS_CHAT,payload:{model:POLLINATIONS_MODEL,messages}},{url:FALLBACK_CHAT,payload:{model:FALLBACK_MODEL,messages,reasoning:true}}];}
class Agent{
  constructor(settings,memory,deps){this.settings=settings||{};this.memory=memory||[];this.deps=deps||{};}
  _fetch(){return this.deps.fetchImpl||fetch;}
  async chatStream(messages,onEvent,shouldStop){const providers=providersFor(messages),doFetch=this._fetch();let lastErr=null;
    for(const p of providers){const body={...p.payload,stream:true};let contentParts="",reasonParts="";try{const ctrl=new AbortController();const stopPoll=shouldStop?setInterval(()=>{if(shouldStop())ctrl.abort();},100):null;const timer=setTimeout(()=>ctrl.abort(),HTTP_TIMEOUT*1000);try{const resp=await doFetch(p.url,{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA},body:JSON.stringify(body),signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);const reader=resp.body.getReader(),decoder=new TextDecoder();let buf="",streamedBytes=0;for(;;){const chunk=await reader.read();if(chunk.done)break;streamedBytes+=chunk.value.byteLength;if(streamedBytes>4*1024*1024){await reader.cancel();throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");}if(shouldStop&&shouldStop())break;buf+=decoder.decode(chunk.value,{stream:true});const lines=buf.split("\n");buf=lines.pop();const r=consumeSseLines(lines,onEvent);if(r.error)throw new Error(r.error);contentParts+=r.content;reasonParts+=r.reasoning;if(r.done)break;}if(buf){const r=consumeSseLines([buf],onEvent);if(r.error)throw new Error(r.error);contentParts+=r.content;reasonParts+=r.reasoning;}}finally{clearTimeout(timer);if(stopPoll)clearInterval(stopPoll);}if(contentParts||reasonParts||(shouldStop&&shouldStop()))return{content:contentParts,reasoning:reasonParts};lastErr=new Error("پاسخ خالی از سرویس");}catch(exc){if(contentParts||reasonParts)return{content:contentParts,reasoning:reasonParts};lastErr=exc;if(shouldStop&&shouldStop())return{content:"",reasoning:""};await sleep(1500,shouldStop);if(shouldStop&&shouldStop())return{content:"",reasoning:""};}}
    for(const p of providers){try{if(shouldStop&&shouldStop())return{content:"",reasoning:""};const ctrl=new AbortController(),stopPoll=shouldStop?setInterval(()=>{if(shouldStop())ctrl.abort();},100):null,timer=setTimeout(()=>ctrl.abort(),HTTP_TIMEOUT*1000);let result;try{const resp=await this._fetch()(p.url,{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA},body:JSON.stringify(p.payload),signal:ctrl.signal});if(!resp.ok)throw new Error("HTTP "+resp.status);const text=await resp.text();if(Buffer.byteLength(text)>2*1024*1024)throw new Error("پاسخ سرویس بیش از اندازه بزرگ است");result=JSON.parse(text);}finally{clearTimeout(timer);if(stopPoll)clearInterval(stopPoll);}const message=((result.choices||[{}])[0]||{}).message||{};return{content:message.content||"",reasoning:message.reasoning||""};}catch(exc){lastErr=exc;if(shouldStop&&shouldStop())return{content:"",reasoning:""};}}
    if(shouldStop&&shouldStop())return{content:"",reasoning:""};throw new Error("سرویس هوش مصنوعی پاسخ نداد: "+(lastErr?lastErr.message:""));}
  async run(history,onEvent,shouldStop){const emit=onEvent||(()=>{}),messages=buildMessages(systemPrompt(this.settings.agent_name,this.memory),history||[]),reasoningAll=[];let content="";
    for(let round=0;round<MAX_TOOL_ROUNDS;round++){if(shouldStop&&shouldStop())return{answer:"⏹ متوقف شد.",reasoning:reasoningAll.join("\n").trim(),stopped:true};const res=await this.chatStream(messages,emit,shouldStop);content=res.content||"";if(res.reasoning)reasoningAll.push(res.reasoning);if(shouldStop&&shouldStop())return{answer:"⏹ متوقف شد."+(content.trim()?"\n"+content.trim():""),reasoning:reasoningAll.join("\n").trim(),stopped:true};const match=TOOL_BLOCK_RE.exec(content);if(!match)return{answer:content.trim(),reasoning:reasoningAll.join("\n").trim(),stopped:false};let call;try{call=JSON.parse(match[1]);}catch(_err){return{answer:content.trim(),reasoning:reasoningAll.join("\n").trim(),stopped:false};}if(shouldStop&&shouldStop())return{answer:"⏹ متوقف شد."+(content.trim()?"\n"+content.trim():""),reasoning:reasoningAll.join("\n").trim(),stopped:true};const name=call.name||"",args=call.args||{};emit("tool",name);let resultText;try{resultText=await this.executeTool(name,args);}finally{emit("tool_done",name);}messages.push({role:"assistant",content});messages.push({role:"user",content:"نتیجه ابزار "+name+":\n"+resultText});}
    return{answer:"به سقف دفعات استفاده از ابزار رسیدم؛ همین‌جا جمع‌بندی می‌کنم: "+(content||""),reasoning:reasoningAll.join("\n").trim(),stopped:false};}
  async executeTool(name,args){args=args||{};if(name==="remember"){/* سقف حافظه (Finding 9): حداکثر ۵۰ واقعیت، هر کدام حداکثر ۲۰۰ کاراکتر، بدون تکراری؛ واقعیت جدیدِ بعد از سقف قدیمی‌ترین را بیرون می‌اندازد. */const res=addMemoryFact(this.memory,args.fact);if(res.added&&this.deps.saveMemory)this.deps.saveMemory(this.memory);return"در حافظه ذخیره شد.";}if(name==="get_time")return formatLocalTime();const map=toolsMap(this.deps),fn=map[name];if(!fn)return"ابزار ناشناخته: "+name;try{return await fn(args);}catch(exc){return"خطای ابزار "+name+": "+(exc&&exc.message?exc.message:String(exc));}}
}
function formatLocalTime(){const d=new Date(),p=n=>(n<10?"0":"")+n;return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+" "+p(d.getHours())+":"+p(d.getMinutes())+":"+p(d.getSeconds());}
function toolsMap(deps){const openPath=deps&&deps.openPath;return{web_search:a=>tools.toolWebSearch(a),web_fetch:a=>tools.toolWebFetch(a),generate_image:a=>tools.toolGenerateImage(a,openPath),run_python:a=>tools.toolRunPython(a,deps&&deps.pythonGate),write_file:a=>tools.toolWriteFile(a),read_file:a=>tools.toolReadFile(a),get_weather:a=>tools.toolGetWeather(a),get_exchange_rate:a=>tools.toolExchangeRate(a),wikipedia_summary:a=>tools.toolWikipedia(a)};}
module.exports={APP_NAME:"Aura",APP_VERSION, POLLINATIONS_CHAT,POLLINATIONS_MODEL,FALLBACK_CHAT,FALLBACK_MODEL,MAX_TOOL_ROUNDS,HTTP_TIMEOUT,TOOL_BLOCK_RE,systemPrompt,consumeSseLines,formatLocalTime,Agent};
