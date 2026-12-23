import {ingestNdr} from "@/lib/conversations";
export const runtime="nodejs";
export async function POST(request:Request){
 try{
  const body=await request.json(),event=body?.data||body?.ndr||body;
  if(body?.event&&body.event!=="ndr.created")return Response.json({received:true,ignored:true});
  const result=await ingestNdr(event,process.env.TMS_API_KEY||null);
  return Response.json({received:true,conversation_id:result.conversation.id,created:result.created});
 }catch(error){return Response.json({error:error instanceof Error?error.message:"Invalid TMS webhook."},{status:400});}
}
