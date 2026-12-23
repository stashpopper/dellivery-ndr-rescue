import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {all} from "@/lib/db";
import {createSandboxNdr,getNdr} from "@/lib/tms-client";
import {ingestNdr} from "@/lib/conversations";
export const runtime="nodejs";
export async function GET(request:Request){
 const u=new URL(request.url),fields=["status","reason_code","language","brand","outcome","human_takeover"],clauses:string[]=[],values:unknown[]=[];
 for(const f of fields){const v=u.searchParams.get(f);if(v){clauses.push(f==="brand"?"brand LIKE ?":f+"=?");values.push(f==="brand"?"%"+v+"%":f==="human_takeover"?(v==="true"?1:0):v);}}
 const rows=await all<any>("SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id) AS message_count FROM conversations c "+(clauses.length?"WHERE "+clauses.join(" AND "):"")+" ORDER BY c.updated_at DESC LIMIT 300",values);
 return Response.json(rows.map(({tms_api_key_enc:_secret,...row})=>row));
}
export async function POST(request:Request){
 try{
  const body=await request.json(),key=String(body.tms_api_key||"");
  if(key){
   const created=await createSandboxNdr(key,{reason_code:String(body.reason_code||"CUSTOMER_NOT_REACHABLE"),language:String(body.language||"en"),customer_name:String(body.customer_name||"Demo Customer")});
   let ndr=created?.ndr||created?.event||created?.data||created;
   if(!ndr.awb){const awb=String(created.awb||created.shipment?.awb||"");if(awb){const rows=await getNdr(key,"open",awb);ndr=rows[0]||ndr;}}
   const result=await ingestNdr(ndr,key,String(body.language||"en"));
   return Response.json({conversation_id:result.conversation.id,messages:[{text:result.opening}],created:result.created});
  }
  const pack=path.join(process.cwd(),"data","pilot_pack","ndr_events.jsonl");let sample:any={};if(fs.existsSync(pack)){const line=fs.readFileSync(pack,"utf8").split(/\r?\n/).find(Boolean);if(line)sample=JSON.parse(line);}
  sample={...sample,ndr_id:"DEMO-"+crypto.randomUUID().slice(0,8),awb:"DEMO-"+crypto.randomUUID().replace(/-/g,"").slice(0,10).toUpperCase(),reason_code:String(body.reason_code||sample.reason_code||"CUSTOMER_NOT_REACHABLE"),brand:String(body.brand||sample.brand||"Demo Brand"),customer:{...(sample.customer||{}),name:String(body.customer_name||"Demo Customer"),preferred_language:String(body.language||"en")},address:{...(sample.address||{}),city:sample.address?.city||"Kolkata"}};
  const result=await ingestNdr(sample,null,String(body.language||"en"));
  return Response.json({conversation_id:result.conversation.id,messages:[{text:result.opening}],created:true,simulated:true});
 }catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to create an NDR."},{status:502});}
}
