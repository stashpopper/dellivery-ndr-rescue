import {getConversation,listMessages,addMessage,addTimeline,run,decryptSecret} from "@/lib/db";
import {processCustomerTurn,safeAgentReply} from "@/lib/agent";
export const runtime="nodejs";
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;const body=await request.json();const text=String(body.text||"").trim();const role=String(body.role||"customer");
 if(!text)return Response.json({error:"Message text is required."},{status:400});
 const c=await getConversation(id);if(!c)return Response.json({error:"Conversation not found."},{status:404});
 if(c.opted_out)return Response.json({error:"This shipment is opted out; automated messaging is blocked."},{status:409});
 if(role==="agent"){
  if(!c.human_takeover)return Response.json({error:"Enable human takeover before sending a manual reply."},{status:409});
  await addMessage(id,"agent",text);await addTimeline(id,c.awb,"human agent reply",{text_preview:"[stored in conversation thread]"});
  return Response.json({messages:[{text,role:"agent"}]});
 }
 if(c.human_takeover)return Response.json({error:"AI is paused while an operations agent has taken over."},{status:409});
 const history=await listMessages(id);await addMessage(id,"customer",text);
 const result=await processCustomerTurn(c,text,history,decryptSecret(c.tms_api_key_enc));
 const reply=await safeAgentReply(result.reply,text,result.language,c.customer_name,c.brand);
 await addMessage(id,"assistant",reply);await addTimeline(id,c.awb,"outbound message",{kind:"reply",language:result.language});
 await run("UPDATE conversations SET status=?,outcome=?,language=?,updated_at=? WHERE id=?",[result.status,result.outcome,result.language,new Date().toISOString(),id]);
 return Response.json({messages:[{text:reply,role:"assistant"}],action:result.action,outcome:result.outcome});
}
