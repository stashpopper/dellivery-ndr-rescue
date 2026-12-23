import crypto from "node:crypto";
import {addMessage,addTimeline,get,run,type ConversationRow} from "@/lib/db";
import {makeOpening} from "@/lib/agent";
import {encryptSecret} from "@/lib/db";
import {normalizeLanguage} from "@/lib/language";

export async function ingestNdr(raw:any,apiKey:string|null,languageOverride?:string):Promise<{conversation:ConversationRow;opening:string;created:boolean}>{
 const ndr=raw?.ndr||raw?.event||raw?.data||raw;
 const awb=String(ndr?.awb||ndr?.shipment?.awb||"").trim();
 if(!awb)throw new Error("The TMS NDR response did not include an AWB.");
 const existing=await get<ConversationRow>("SELECT * FROM conversations WHERE awb=? AND ndr_id=?",[awb,String(ndr.ndr_id||ndr.id||"")]);
 if(existing){
  const messages=await get<any>("SELECT text FROM messages WHERE conversation_id=? AND role='assistant' ORDER BY created_at ASC",[existing.id]);
  return{conversation:existing,opening:messages?.text||"",created:false};
 }
 const customer=ndr.customer||ndr.shipment?.customer||{};
 const address=ndr.address||ndr.shipment?.address||{};
 const now=new Date().toISOString();
 const row:ConversationRow={
  id:crypto.randomUUID(),awb,ndr_id:String(ndr.ndr_id||ndr.id||"NDR-"+crypto.randomUUID().slice(0,8)),
  brand:String(ndr.brand||"Dellivery pilot"),language:normalizeLanguage(languageOverride||customer.preferred_language||ndr.language||"en"),
  reason_code:String(ndr.reason_code||ndr.reason||"CUSTOMER_NOT_REACHABLE"),status:"open",outcome:null,
  human_takeover:0,opted_out:0,reminder_sent_at:null,tms_api_key_enc:apiKey?encryptSecret(apiKey):null,
  customer_name:String(customer.name||ndr.customer_name||"Customer"),city:String(address.city||ndr.city||""),
  created_at:now,updated_at:now
 };
 await run("INSERT INTO conversations(id,awb,ndr_id,brand,language,reason_code,status,outcome,human_takeover,opted_out,reminder_sent_at,tms_api_key_enc,customer_name,city,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
 [row.id,row.awb,row.ndr_id,row.brand,row.language,row.reason_code,row.status,row.outcome,row.human_takeover,row.opted_out,row.reminder_sent_at,row.tms_api_key_enc,row.customer_name,row.city,row.created_at,row.updated_at]);
 await addTimeline(row.id,awb,"NDR ingested",{ndr_id:row.ndr_id,reason_code:row.reason_code,brand:row.brand});
 const opening=makeOpening(row);
 await addMessage(row.id,"assistant",opening);
 await addTimeline(row.id,awb,"outbound message",{kind:"opening",language:row.language});
 return{conversation:row,opening,created:true};
}
