import fs from "node:fs";
import path from "node:path";
export const runtime="nodejs";
export async function GET(){
 const file=path.join(process.cwd(),"docs","eval_report.json");
 if(!fs.existsSync(file))return Response.json({ready:false,message:"Run npm run eval to generate the 300-sample evaluation report."});
 return Response.json(JSON.parse(fs.readFileSync(file,"utf8")));
}
