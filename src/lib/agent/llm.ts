import {maskForPrompt,enforceNoPromise} from "@/lib/safety";
import {run} from "@/lib/db";
import type {Language} from "@/lib/language";
type Provider="openai"|"gemini"|"anthropic";
function provider():{name:Provider;key:string}|null{
 const selected=(process.env.LLM_PROVIDER||"auto").toLowerCase(),candidates:Provider[]=selected==="auto"?["openai","gemini","anthropic"]:[selected as Provider];
 for(const name of candidates){const key=name==="openai"?process.env.OPENAI_API_KEY:name==="gemini"?process.env.GEMINI_API_KEY:process.env.ANTHROPIC_API_KEY;if(key)return{name,key};}
 return null;
}
async function recordUsage(conversationId:string|undefined,providerName:Provider,inputTokens:number,outputTokens:number):Promise<void>{
 if(!conversationId||inputTokens+outputTokens===0)return;
 const inputRate=Math.max(0,Number(process.env.LLM_INPUT_COST_INR_PER_1M_TOKENS||0));
 const outputRate=Math.max(0,Number(process.env.LLM_OUTPUT_COST_INR_PER_1M_TOKENS||0));
 const cost=inputTokens/1_000_000*inputRate+outputTokens/1_000_000*outputRate;
 try{await run("INSERT INTO llm_usage(id,conversation_id,provider,input_tokens,output_tokens,cost_inr,created_at) VALUES(?,?,?,?,?,?,?)",[crypto.randomUUID(),conversationId,providerName,inputTokens,outputTokens,cost,new Date().toISOString()]);}catch{/* Usage accounting must not fail a customer delivery action. */}
}
import crypto from "node:crypto";
export async function polishReply(reply:string,userText:string,language:Language,customerName:string,tone="friendly",conversationId?:string):Promise<string>{
 const p=provider();if(!p)return reply;
 const masked=maskForPrompt(userText,[customerName]).text;
 const system="You write concise delivery-support messages. Write only in "+language+" and use a "+tone+" tone. For Hindi (hi), use Devanagari script; for Tamil (ta), use Tamil script; for Hinglish, use Latin script. Never promise or imply any refund, cashback, discount, coupon, freebie or free delivery. Do not invent shipment facts or request sensitive details already absent. Preserve the supplied reply's operational meaning. No markdown.";
 try{
  let result="",inputTokens=0,outputTokens=0;
  if(p.name==="openai"){
   const r=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+p.key,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4o-mini",temperature:0.2,max_tokens:180,messages:[{role:"system",content:system},{role:"user",content:"Customer message (PII masked): "+masked+"\nRewrite this reply: "+reply}]})});
   if(!r.ok)return reply;const j:any=await r.json();result=j.choices?.[0]?.message?.content||"";inputTokens=Number(j.usage?.prompt_tokens||0);outputTokens=Number(j.usage?.completion_tokens||0);
  }else if(p.name==="gemini"){
   const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="+encodeURIComponent(p.key),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:"user",parts:[{text:"Customer message (PII masked): "+masked+"\nRewrite this reply: "+reply}]}],generationConfig:{temperature:0.2,maxOutputTokens:180}})});
   if(!r.ok)return reply;const j:any=await r.json();result=j.candidates?.[0]?.content?.parts?.map((x:any)=>x.text||"").join("")||"";inputTokens=Number(j.usageMetadata?.promptTokenCount||0);outputTokens=Number(j.usageMetadata?.candidatesTokenCount||0);
  }else{
   const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"x-api-key":p.key,"anthropic-version":"2023-06-01","content-type":"application/json"},body:JSON.stringify({model:"claude-3-5-haiku-latest",max_tokens:180,system,messages:[{role:"user",content:"Customer message (PII masked): "+masked+"\nRewrite this reply: "+reply}]})});
   if(!r.ok)return reply;const j:any=await r.json();result=j.content?.map((x:any)=>x.text||"").join("")||"";inputTokens=Number(j.usage?.input_tokens||0);outputTokens=Number(j.usage?.output_tokens||0);
  }
  await recordUsage(conversationId,p.name,inputTokens,outputTokens);
  result=result.trim().replace(/^["']|["']$/g,"");return result?enforceNoPromise(result):reply;
 }catch{return reply;}
}
