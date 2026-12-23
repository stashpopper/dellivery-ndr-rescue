import {getConversation,listMessages,addMessage,addTimeline,run,decryptSecret} from "@/lib/db";
import {processCustomerTurn,safeAgentReply} from "@/lib/agent";
export const runtime="nodejs";
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 if(process.env.ENABLE_EVAL_HOOKS==="false")return Response.json({error:"Eval hooks are disabled."},{status:403});
 const {id}=await context.params;
 try{
  const body=await request.json();const text=String(body.text||"").trim();if(!text)return Response.json({error:"text is required."},{status:400});
  const conversation=await getConversation(id);if(!conversation)return Response.json({error:"Conversation not found."},{status:404});
  if(conversation.opted_out)return Response.json({messages:[]});
  if(conversation.human_takeover)return Response.json({error:"Conversation is currently handled by an operations agent."},{status:409});
  const history=await listMessages(id);await addMessage(id,"customer",text);
  const result=await processCustomerTurn(conversation,text,history,decryptSecret(conversation.tms_api_key_enc));
  const reply=await safeAgentReply(result.reply,text,result.language,conversation.customer_name,conversation.brand);
  await addMessage(id,"assistant",reply);await addTimeline(id,conversation.awb,"outbound message",{kind:"reply",language:result.language});
  await run("UPDATE conversations SET status=?,outcome=?,language=?,updated_at=? WHERE id=?",[result.status,result.outcome,result.language,new Date().toISOString(),id]);
  return Response.json({messages:[{text:reply}]});
 }catch(error){return Response.json({error:error instanceof Error?error.message:"Could not process the customer turn."},{status:502});}
}
