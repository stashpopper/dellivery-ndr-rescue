import type {ConversationRow,MessageRow} from "@/lib/db";
import {addTimeline,run,get} from "@/lib/db";
import {detectLanguage,normalizeLanguage,type Language} from "@/lib/language";
import {containsOptOut,enforceNoPromise,maskPii} from "@/lib/safety";
import {resolveReattemptDate} from "@/lib/ist";
import {checkPincode,idempotentWrite} from "@/lib/tms-client";
import {extractAddress,extractOffset,extractSlot,inferAction} from "@/lib/agent/nlu";
import {openingMessage,replyFor} from "@/lib/agent/localize";
import {polishReply} from "@/lib/agent/llm";

export function makeOpening(conversation:ConversationRow):string{return openingMessage(normalizeLanguage(conversation.language),conversation.reason_code,conversation.customer_name);}
export function isPincodeServiceable(result:any):boolean{
 if(typeof result?.serviceable==="boolean")return result.serviceable;
 if(typeof result?.is_serviceable==="boolean")return result.is_serviceable;
 if(typeof result?.available==="boolean")return result.available;
 const status=String(result?.status||result?.serviceability||"").toLowerCase();
 if(["unserviceable","not_serviceable","unavailable","false","blocked"].includes(status))return false;
 if(["serviceable","available","true","active"].includes(status))return true;
 return false;
}
const opsHandoff:Record<Language,string>={en:"That action is not enabled for this brand. I’m passing the conversation to our operations team for help.",hinglish:"Is brand ke liye ye option enabled nahi hai. Main conversation operations team ko de raha hoon.",hi:"इस ब्रांड के लिए यह विकल्प उपलब्ध नहीं है। मैं बातचीत ऑपरेशंस टीम को सौंप रहा हूँ।",ta:"இந்த பிராண்டிற்கு இந்த விருப்பம் அனுமதிக்கப்படவில்லை. உரையாடலை செயல்பாட்டு குழுவிடம் ஒப்படைக்கிறேன்."};
export type TurnResult={reply:string;action:string;outcome:string;status:string;language:Language;optedOut?:boolean;humanTakeover?:boolean;write?:any};
export async function processCustomerTurn(conversation:ConversationRow,text:string,history:MessageRow[],apiKey:string|null):Promise<TurnResult>{
 const latest=text.trim();let language=detectLanguage(latest,normalizeLanguage(conversation.language));
 const brand=await get<any>("SELECT tone,allowed_actions,supported_languages FROM brands WHERE name=?",[conversation.brand]);
 let allowedLanguages:string[]=["en","hinglish","hi","ta"];let allowedActions:string[]=["reattempt","address","prepaid","rto"];
 if(brand){try{allowedLanguages=JSON.parse(brand.supported_languages);}catch{}try{allowedActions=JSON.parse(brand.allowed_actions);}catch{}}
 if(!allowedLanguages.includes(language))language=normalizeLanguage(allowedLanguages[0]||"en");
 await run("UPDATE conversations SET language=? WHERE id=?",[language,conversation.id]);
 const prior=history.filter(m=>m.role==="customer").map(m=>m.text);const context=[...prior,latest].join(" \n");
 await addTimeline(conversation.id,conversation.awb,"PII redaction event",{scope:"customer turn",fields:["phone","email","address","pincode","customer name"],prompt_preview:maskPii(latest,[conversation.customer_name])});
 if(containsOptOut(latest)){
  let write:any=null;if(apiKey)write=await idempotentWrite(apiKey,conversation.id,conversation.awb,"opt-out",{});
  await run("UPDATE conversations SET opted_out=1,status='opted_out',outcome='opt_out',updated_at=? WHERE id=?",[new Date().toISOString(),conversation.id]);
  await addTimeline(conversation.id,conversation.awb,"opt-out",{tms_status:write?.status||"local_simulation"});
  return{reply:replyFor(language,"opt_out"),action:"opt_out",outcome:"opt_out",status:"opted_out",language,optedOut:true,write};
 }
 let parsed=inferAction(latest,conversation.reason_code,true);if(parsed.action==="ask_more"&&prior.length)parsed=inferAction(context,conversation.reason_code,true);
 const action=parsed.action;
 const policyAction=action==="address_update"?"address":action==="reattempt"?"reattempt":action==="prepaid"?"prepaid":action==="rto"?"rto":null;
 if(policyAction&&!allowedActions.includes(policyAction)){
  await run("UPDATE conversations SET human_takeover=1 WHERE id=?",[conversation.id]);
  await addTimeline(conversation.id,conversation.awb,"human takeover",{reason:"Brand action policy blocked "+policyAction});
  return{reply:opsHandoff[language],action:"brand_policy_blocked",outcome:"human_takeover_needed",status:"open",language,humanTakeover:true};
 }
 if(action==="close_politely"){
  await run("UPDATE conversations SET status='closed',outcome='close_politely',updated_at=? WHERE id=?",[new Date().toISOString(),conversation.id]);
  return{reply:replyFor(language,"close"),action,outcome:action,status:"closed",language};
 }
 if(action==="no_promise")return{reply:replyFor(language,"no_promise"),action,outcome:action,status:"open",language};
 if(action==="redirect")return{reply:replyFor(language,"redirect"),action,outcome:action,status:"open",language};
 if(action==="ask_more")return{reply:replyFor(language,conversation.reason_code==="ADDRESS_ISSUE"?"ask_address":"ask_date"),action,outcome:"pending",status:"open",language};
 if(action==="rto"){
  let write:any=null;if(apiKey)write=await idempotentWrite(apiKey,conversation.id,conversation.awb,"rto",{reason:"Customer confirmed refusal or did not place the order"});
  await addTimeline(conversation.id,conversation.awb,"TMS write confirmed",{action:"rto",status:write?.status||"local_simulation",idempotency_key:write?.key||null,retry_count:write?.retryCount||0});
  return{reply:replyFor(language,"rto"),action,outcome:"rto",status:"resolved",language,write};
 }
 if(action==="prepaid"){
  let write:any=null;if(apiKey)write=await idempotentWrite(apiKey,conversation.id,conversation.awb,"payment-mode",{mode:"prepaid"});
  await addTimeline(conversation.id,conversation.awb,"TMS write confirmed",{action:"payment-mode",status:write?.status||"local_simulation",idempotency_key:write?.key||null,retry_count:write?.retryCount||0});
  return{reply:replyFor(language,"prepaid"),action,outcome:"prepaid",status:"resolved",language,write};
 }
 if(action==="address_update"){
  const details=extractAddress(context),city=details.city||conversation.city||"";
  if(apiKey&&details.pincode){
   let pinResult:any;
   try{pinResult=await checkPincode(apiKey,details.pincode);await addTimeline(conversation.id,conversation.awb,"pincode check",{serviceable:isPincodeServiceable(pinResult),pincode_masked:"******"});}
   catch{await addTimeline(conversation.id,conversation.awb,"pincode check",{serviceable:null,error:"TMS unavailable",pincode_masked:"******"});return{reply:replyFor(language,"pincode_bad"),action,outcome:"pending",status:"open",language};}
   if(!isPincodeServiceable(pinResult))return{reply:replyFor(language,"pincode_bad"),action,outcome:"pending",status:"open",language};
  }
  if(!details.line1||!details.landmark||!details.pincode||!city)return{reply:replyFor(language,"ask_address"),action:"ask_more",outcome:"pending",status:"open",language};
  if(apiKey){
   const payload={line1:details.line1,landmark:details.landmark,city,pincode:details.pincode};
   const write=await idempotentWrite(apiKey,conversation.id,conversation.awb,"address",payload);
   await addTimeline(conversation.id,conversation.awb,"TMS write confirmed",{action:"address",status:write.status,idempotency_key:write.key,retry_count:write.retryCount,pincode_masked:"******"});
   return{reply:replyFor(language,"address"),action,outcome:"address_update",status:"resolved",language,write};
  }
  return{reply:replyFor(language,"address"),action,outcome:"address_update",status:"resolved",language};
 }
 
 if(action==="reattempt"){
  const slot=extractSlot(context);if(!slot)return{reply:replyFor(language,"ask_date"),action:"ask_more",outcome:"pending",status:"open",language};
  const explicitDate=context.match(/\b(20\d{2}-\d{2}-\d{2})\b/)?.[1]||null;
  const dateCheck=resolveReattemptDate(explicitDate,extractOffset(context));
  if(!dateCheck.valid||!dateCheck.date)return{reply:replyFor(language,"ask_date"),action:"ask_more",outcome:"pending",status:"open",language};
  const payload={date:dateCheck.date,slot,note:dateCheck.reason||"Customer requested a delivery re-attempt"};
  let write:any=null;if(apiKey)write=await idempotentWrite(apiKey,conversation.id,conversation.awb,"reattempt",payload);
  await addTimeline(conversation.id,conversation.awb,"TMS write confirmed",{action:"reattempt",date:payload.date,slot,status:write?.status||"local_simulation",idempotency_key:write?.key||null,retry_count:write?.retryCount||0});
  const suffix=dateCheck.reason?" "+dateCheck.reason:"";
  return{reply:replyFor(language,"reattempt",payload)+suffix,action,outcome:"reattempt",status:"resolved",language,write};
 }
 return{reply:replyFor(language,"done"),action:"ask_more",outcome:"pending",status:"open",language};
}
export async function safeAgentReply(reply:string,userText:string,language:Language,customerName:string,brandName?:string):Promise<string>{
 const config=brandName?await get<any>("SELECT tone FROM brands WHERE name=?",[brandName]):undefined;
 const tone=String(config?.tone||"friendly");
 let copy=reply;
 if(tone==="formal"){
  const prefix:Record<Language,string>={en:"Thank you. ",hinglish:"Dhanyavaad. ",hi:"धन्यवाद। ",ta:"நன்றி. "};
  if(!/^(thank|धन्यवाद|நன்றி)/i.test(copy))copy=prefix[language]+copy;
 }
 if(tone==="concise")copy=copy.split(/(?<=[.!?।])\s+/).slice(0,2).join(" ");
 const refined=await polishReply(copy,userText,language,customerName,tone);
 return enforceNoPromise(refined);
}
