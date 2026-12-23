import {checkPincode} from "@/lib/tms-client";
export const runtime="nodejs";
export async function GET(request:Request,context:{params:Promise<{pincode:string}>}){
 const {pincode}=await context.params;const key=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";
 if(!/^[1-9]\d{5}$/.test(pincode))return Response.json({error:"Invalid six-digit pincode."},{status:400});
 if(!key)return Response.json({error:"Authorization bearer key is required."},{status:401});
 try{return Response.json(await checkPincode(key,pincode));}
 catch(error){return Response.json({error:error instanceof Error?error.message:"Pincode lookup failed."},{status:502});}
}
