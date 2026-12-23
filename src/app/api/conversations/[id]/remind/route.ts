import {getConversation,addMessage,addTimeline,run,get} from "@/lib/db";
import {replyFor} from "@/lib/agent/localize";
import {normalizeLanguage} from "@/lib/language";
export const runtime="nodejs";
export async function POST(_request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;const c=await getConversation(id);if(!c)return Response.json({error:"Conversation not found."},{status:404});
 if(c.opted_out||c.status==="opted_out")return Response.json({sent:false,reason:"opted_out"});
 if(c.human_takeover)return Response.json({sent:false,reason:"human_takeover"});
 if(c.status!=="open")return Response.json({sent:false,reason:"conversation_not_open"});
 const customerReply=await get<any>("SELECT id FROM messages WHERE conversation_id=? AND role='customer' LIMIT 1",[id]);
 if(customerReply)return Response.json({sent:false,reason:"customer_replied"});
 const now=new Date().toISOString();
 const changed=await run("UPDATE conversations SET reminder_sent_at=?,updated_at=? WHERE id=? AND reminder_sent_at IS NULL AND opted_out=0 AND human_takeover=0",[now,now,id]);
 if(!changed.changes)return Response.json({sent:false,reason:"already_sent"});
 const reply=replyFor(normalizeLanguage(c.language),"no_reply");
 await addMessage(id,"assistant",reply);await addTimeline(id,c.awb,"reminder sent",{attempt:1});
 return Response.json({sent:true,messages:[{text:reply}]});
}
