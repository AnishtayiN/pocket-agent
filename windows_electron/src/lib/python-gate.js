"use strict";
/* گیت تأیید اجرای پایتون (Findings 5+7): هیچ کد پایتونی بدون اجازهٔ صریح
   کاربر اجرا نمی‌شود. «همیشه برای این نشست» فقط در حافظهٔ همین نمونه
   می‌ماند — با شروع تازهٔ برنامه (نمونهٔ تازه) دوباره سؤال می‌شود و
   هرگز روی دیسک ذخیره نمی‌شود. بدون Electron؛ با node خالص تست‌پذیر است. */
function createPythonGate(askUser){
  let allowAlways=false;
  async function requestRun(code){
    if(allowAlways)return true;
    if(typeof askUser!=="function")return false;
    let answer=null;
    try{answer=await askUser(code)||{};}catch(_e){return false;}
    if(answer.allowed&&answer.always)allowAlways=true;
    return !!answer.allowed;
  }
  return{requestRun};
}
module.exports={createPythonGate};
