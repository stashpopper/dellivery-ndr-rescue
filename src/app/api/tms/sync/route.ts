import {getNdr} from "@/lib/tms-client";
import {ingestNdr} from "@/lib/conversations";
export const runtime="nodejs";
export async function POST(request:Request){
 try{
  const body=await request.json();const key=String(body.tms_api_key||"");if(!key)return Response.json({error:"tms_api_key is required."},{status:400});
  const rows=await getNdr(key,"open");let created=0;
  for(const ndr of rows){try{const result=await ingestNdr(ndr,key);if(result.created)created++;}catch{/* skip an individual malformed NDR and continue */}}
  return Response.json({received:rows.length,created});
 }catch(error){return Response.json({error:error instanceof Error?error.message:"TMS sync failed."},{status:502});}
}
