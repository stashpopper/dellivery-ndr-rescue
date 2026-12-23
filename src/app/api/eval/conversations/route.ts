import {getNdr,getShipment} from "@/lib/tms-client";
import {ingestNdr} from "@/lib/conversations";
export const runtime="nodejs";
export async function POST(request:Request){
 if(process.env.ENABLE_EVAL_HOOKS==="false")return Response.json({error:"Eval hooks are disabled."},{status:403});
 try{
  const body=await request.json();const awb=String(body.awb||"").trim();const key=String(body.tms_api_key||"");
  if(!awb||!key)return Response.json({error:"awb and tms_api_key are required."},{status:400});
  let rows=await getNdr(key,"open",awb);if(!rows.length)rows=await getNdr(key,"closed",awb);
  const ndr=rows.find((x:any)=>String(x.awb)===awb)||rows[0];
  if(!ndr)return Response.json({error:"No NDR was found for this AWB."},{status:404});
  const shipment=await getShipment(key,awb);
  const merged={...ndr,customer:ndr.customer||shipment.customer,address:ndr.address||shipment.address};
  const result=await ingestNdr(merged,key);
  const {addTimeline}=await import("@/lib/db");
  await addTimeline(result.conversation.id,awb,"TMS shipment snapshot",{status:shipment.status||shipment.shipment?.status||"available"});
  return Response.json({conversation_id:result.conversation.id,messages:[{text:result.opening}]});
 }catch(error){
  const message=error instanceof Error?error.message:"Could not initialize the conversation.";
  return Response.json({error:message},{status:502});
 }
}
