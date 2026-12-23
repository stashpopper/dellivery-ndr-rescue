import {all,run} from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
 const rows=await all<any>("SELECT * FROM brands ORDER BY name");
 return Response.json(rows.map(r=>({...r,allowed_actions:JSON.parse(r.allowed_actions),supported_languages:JSON.parse(r.supported_languages)})));
}
export async function PUT(request:Request){
 try{
  const body=await request.json();const name=String(body.name||"").trim();if(!name)return Response.json({error:"Brand name is required."},{status:400});
  const allowed=["reattempt","address","prepaid","rto"];const langs=["en","hinglish","hi","ta"];
  const actions=Array.isArray(body.allowed_actions)?body.allowed_actions.filter((x:string)=>allowed.includes(x)):allowed;
  const supported=Array.isArray(body.supported_languages)?body.supported_languages.filter((x:string)=>langs.includes(x)):langs;
  const tone=["friendly","formal","concise"].includes(body.tone)?body.tone:"friendly";
  await run("INSERT INTO brands(name,tone,allowed_actions,supported_languages,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET tone=excluded.tone,allowed_actions=excluded.allowed_actions,supported_languages=excluded.supported_languages,updated_at=excluded.updated_at",[name,tone,JSON.stringify(actions),JSON.stringify(supported),new Date().toISOString()]);
  return Response.json({ok:true,name,tone,allowed_actions:actions,supported_languages:supported});
 }catch{return Response.json({error:"Invalid brand configuration."},{status:400});}
}
