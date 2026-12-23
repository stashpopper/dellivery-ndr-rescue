import crypto from "node:crypto";
import {getConversation,addMessage,addTimeline,run,decryptSecret} from "@/lib/db";
import {idempotentWrite} from "@/lib/tms-client";
import {resolveReattemptDate} from "@/lib/ist";
import {replyFor} from "@/lib/agent/localize";
import {voiceScriptFor} from "@/lib/agent/voice";
import {normalizeLanguage} from "@/lib/language";
export const runtime="nodejs";
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params,c=await getConversation(id);if(!c)return Response.json({error:"Not found"},{status:404});
 if(c.opted_out)return Response.json({error:"Shipment is opted out."},{status:409});
 const body=await request.json().catch(()=>({})),dtmf=String(body.dtmf||""),language=normalizeLanguage(c.language),key=decryptSecret(c.tms_api_key_enc);
 const script=voiceScriptFor(language);
 await run("INSERT INTO voice_fallbacks(id,conversation_id,awb,script,status,triggered_at,selection) VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(conversation_id) DO UPDATE SET script=excluded.script,status='queued',triggered_at=excluded.triggered_at",[crypto.randomUUID(),id,c.awb,script,"queued",new Date().toISOString()]);
 await addTimeline(id,c.awb,"voice fallback triggered",{channel:"Web Speech API preview",dtmf_simulation:Boolean(dtmf)});
 if(!dtmf)return Response.json({script,dtmf_options:{"1":"morning","2":"afternoon","3":"evening","9":"opt_out"}});
 if(dtmf==="9"){
  const write=key?await idempotentWrite(key,id,c.awb,"opt-out",{}):null;
  await run("UPDATE conversations SET opted_out=1,status='opted_out',outcome='opt_out',updated_at=? WHERE id=?",[new Date().toISOString(),id]);
  await run("UPDATE voice_fallbacks SET status='completed',selection='9' WHERE conversation_id=?",[id]);
  const text=replyFor(language,"opt_out");await addMessage(id,"assistant",text);
  await addTimeline(id,c.awb,"opt-out",{source:"voice_dtmf",tms_status:write?.status||"local_simulation",retry_count:write?.retryCount||0});
  return Response.json({dtmf,action:"opt_out",messages:[{text}]});
 }
 const slots:Record<string,"morning"|"afternoon"|"evening">={"1":"morning","2":"afternoon","3":"evening"},slot=slots[dtmf];
 if(!slot)return Response.json({error:"Invalid DTMF selection."},{status:400});
 const date=resolveReattemptDate(null,1);if(!date.valid||!date.date)return Response.json({error:"No valid date is available in the next three days."},{status:409});
 const payload={date:date.date,slot,note:"Customer selected via voice fallback"};
 const write=key?await idempotentWrite(key,id,c.awb,"reattempt",payload):null;
 const text=replyFor(language,"reattempt",payload);await addMessage(id,"assistant",text);
 await run("UPDATE conversations SET outcome='reattempt',status='resolved',updated_at=? WHERE id=?",[new Date().toISOString(),id]);
 await run("UPDATE voice_fallbacks SET status='completed',selection=? WHERE conversation_id=?",[dtmf,id]);
 await addTimeline(id,c.awb,"TMS write confirmed",{action:"reattempt",source:"voice_dtmf",date:date.date,slot,status:write?.status||"local_simulation",idempotency_key:write?.key||null,retry_count:write?.retryCount||0});
 return Response.json({dtmf,action:"reattempt",date:date.date,slot,messages:[{text}]});
}
