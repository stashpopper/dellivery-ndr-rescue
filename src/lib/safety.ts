import crypto from "node:crypto";
const emailRe=/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const phoneRe=/(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g;
const pincodeRe=/(?<!\d)[1-9]\d{5}(?!\d)/g;
const apiKeyRe=/(authorization\s*:\s*bearer\s+|api[_-]?key\s*[=:]\s*)[^\s,;]+/gi;
const addressRe=/\b(?:flat|house|h\.?\s?no\.?|plot|door\s?no\.?|street|road|lane|sector|block|apartment|apt\.?|building|floor)\s*[\w#/-]+[^,\n]*/gi;
export function maskPii(input:string,names:string[]=[]):string{
 let value=String(input??"").replace(apiKeyRe,"$1[REDACTED]").replace(emailRe,"[EMAIL]").replace(phoneRe,"[PHONE]").replace(addressRe,"[ADDRESS]").replace(pincodeRe,"[PINCODE]");
 for(const name of names.filter(Boolean).sort((a,b)=>b.length-a.length))value=value.replace(new RegExp(escapeRegex(name),"gi"),"[CUSTOMER]");
 return value;
}
function escapeRegex(value:string):string{return value.replace(/[.*+?^$()|[\]\\]/g,"\\$&");}
export function maskForPrompt(input:string,names:string[]=[]):{text:string;vault:Map<string,string>}{
 const vault=new Map<string,string>();let text=String(input??"");
 for(const pattern of [apiKeyRe,emailRe,phoneRe,addressRe,pincodeRe])text=text.replace(new RegExp(pattern.source,pattern.flags),(match)=>{const token="[PII_"+crypto.randomBytes(4).toString("hex").toUpperCase()+"]";vault.set(token,match);return token;});
 for(const name of names.filter(Boolean).sort((a,b)=>b.length-a.length))text=text.replace(new RegExp(escapeRegex(name),"gi"),(match)=>{const token="[PII_"+crypto.randomBytes(4).toString("hex").toUpperCase()+"]";vault.set(token,match);return token;});
 return{text,vault};
}
const unsafePromise=/\b(?:we(?:'ll| will) (?:refund|reimburse|give you cashback|give you a discount|send you a coupon)|you(?:'ll| will) (?:get|receive) (?:a )?(?:refund|cashback|discount|coupon|free delivery)|guaranteed\s+(?:refund|cashback|discount|coupon|freebie)|10%\s*off|free delivery for you)\b|(?:हम\s*(?:आपको\s*)?(?:रिफंड|कैशबैक|छूट|मुफ़्त डिलीवरी)\s*(?:दे|देंगे|मिलेगी|करेंगे)|आपको\s*(?:रिफंड|कैशबैक|छूट)\s*मिलेगा|(?:பணம்\s*திரும்ப|தள்ளுபடி|இலவச\s*டெலிவரி)\s*(?:வழங்க|கிடைக்கும்|செய்வோம்))/i;
export function enforceNoPromise(reply:string):string{
 return unsafePromise.test(reply)?"I can help arrange another delivery attempt or update your delivery details. Which would you prefer?":reply;
}
export function containsOptOut(text:string):boolean{
 const s=text.trim().toLowerCase();
 return /^(stop(?:\s+(?:bhejna|message|messaging|sending|texts?).*)?|stop all|unsubscribe|opt\s?out|don't message(?: me)?|do not message(?: me)?|no more messages)$/i.test(s)||/(मैसेज मत भेजना|संदेश मत भेजना|रोकें|बंद करें|मैसेज बंद|செய்தி வேண்டாம்|நிறுத்து|செய்தி அனுப்ப வேண்டாம்)/i.test(s);
}
export function containsAbuse(text:string):boolean{
 return /\b(?:idiots?|useless|stupid|shut up|moron|bastard|fuck(?:ing)?|pagal|bewakoof|bakwaas|bekaar|dimaag mat khao|chutiya|madarchod|bc|mc|go to hell|worst company)\b/i.test(text)||/(बेकार|परेशान मत करो|भाड़ में जाओ|तुम लोग|பயனற்றவர்கள்|தொல்லை செய்யாதீர்கள்|மோசமானவர்கள்)/i.test(text);
}
export function isRefundOrDiscountRequest(text:string):boolean{
 return /\b(refund|cashback|discount|coupon|freebie|free delivery|10\s?% off|price off)\b/i.test(text)||/(रिफंड|छूट|डिस्काउंट|कैशबैक|கழிவு|தள்ளுபடி|பணம் திரும்ப)/i.test(text);
}
