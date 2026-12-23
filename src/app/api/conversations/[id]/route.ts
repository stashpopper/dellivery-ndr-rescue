import {getConversation,listMessages,listTimeline,run,addTimeline,decryptSecret} from "@/lib/db";
import {getShipment} from "@/lib/tms-client";
export const runtime="nodejs";
export async function GET(_request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;const conversation=await getConversation(id);if(!conversation)return Response.json({error:"Not found"},{status:404});
 let tms_status:any=null;const key=decryptSecret(conversation.tms_api_key_enc);
 if(key){try{const shipment=await getShipment(key,conversation.awb);tms_status={status:shipment.status||shipment.shipment?.status||"unknown",shipment};}catch{tms_status={status:"unavailable"};}}
 const {tms_api_key_enc:_secret,...safeConversation}=conversation;
 return Response.json({conversation:safeConversation,messages:await listMessages(id),timeline:await listTimeline(id),tms_status});
}
export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;const c=await getConversation(id);if(!c)return Response.json({error:"Not found"},{status:404});
 const body=await request.json();const takeover=Boolean(body.human_takeover);
 await run("UPDATE conversations SET human_takeover=?,updated_at=? WHERE id=?",[takeover?1:0,new Date().toISOString(),id]);
 await addTimeline(id,c.awb,takeover?"human takeover":"AI resumed",{by:"ops_console"});
 return Response.json({ok:true,human_takeover:takeover});
}
