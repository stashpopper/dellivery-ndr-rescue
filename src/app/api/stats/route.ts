import {all,get} from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
 const total=await get<any>("SELECT COUNT(*) AS n FROM conversations");
 const contacted=await get<any>("SELECT COUNT(DISTINCT c.id) AS n FROM conversations c JOIN messages m ON m.conversation_id=c.id WHERE m.role='customer'");
 const resolved=await get<any>("SELECT COUNT(*) AS n FROM conversations WHERE status='resolved'");
 const rescued=await get<any>("SELECT COUNT(*) AS n FROM conversations WHERE outcome IN ('reattempt','address_update','prepaid')");
 const durations=await all<any>("SELECT created_at,updated_at FROM conversations WHERE status='resolved'");
 const seconds=durations.length?durations.reduce((sum,r)=>sum+Math.max(0,(Date.parse(r.updated_at)-Date.parse(r.created_at))/1000),0)/durations.length:0;
 const count=Number(rescued?.n||0);
 return Response.json({total:Number(total?.n||0),contacted:Number(contacted?.n||0),resolved:Number(resolved?.n||0),rescued:count,rescued_pct:Number(total?.n||0)?Math.round(count/Number(total.n)*1000)/10:0,avg_time_to_resolve_seconds:Math.round(seconds),estimated_inr_saved:count*175,cost_per_rescued_inr:0});
}
