import crypto from "node:crypto";
import {createSandboxTenant,createSandboxNdr,tmsRequest,getNdr,getShipment,checkPincode,idempotentWrite} from "../src/lib/tms-client";
import {ingestNdr} from "../src/lib/conversations";
function findValue(value:any,pattern:RegExp,path="$"): {path:string;value:string}|null{
 if(!value||typeof value!=="object")return null;
 for(const [key,item] of Object.entries(value)){
  const current=path+"."+key;
  if(pattern.test(key)&&typeof item==="string"&&item.trim())return{path:current,value:item};
  const nested=findValue(item,pattern,Array.isArray(value)?path+"[]":current);if(nested)return nested;
 }
 return null;
}
function rowsFrom(result:any):any[]{if(Array.isArray(result))return result;return result?.ndr||result?.events||result?.data||result?.items||result?.results||[];}
function shape(value:any):any{if(Array.isArray(value))return value.length?[shape(value[0])]:[];if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,shape(v)]));return typeof value==="string"?"<string>":typeof value;}
let stage="tenant provisioning";
async function main(){
 const tenant=await createSandboxTenant("Dellivery NDR Rescue live smoke "+crypto.randomUUID().slice(0,8));
 const credential=findValue(tenant,/(api.?key|sandbox.?key|tenant.?key|access.?token|bearer.?token|^token$|^key$|api.?secret)/i);
 if(!credential)throw new Error("credential field not recognized; safe shape "+JSON.stringify(shape(tenant)));
 const key=credential.value;
 stage="first open-NDR page";
 const page=await tmsRequest(key,"/v1/ndr?status=open&page=1&per_page=50");
 const firstRows=rowsFrom(page);
 stage="sandbox NDR creation";
 const created=await createSandboxNdr(key,{reason_code:"CUSTOMER_NOT_REACHABLE",language:"en",customer_name:"Local Smoke Test"});
 let row=created?.ndr||created?.event||created?.data||created;
 let awb=findValue(row,/^awb$/i)?.value;
 if(!awb){
  stage="locating generated sandbox AWB";
  const refreshed=await tmsRequest(key,"/v1/ndr?status=open&page=1&per_page=50");
  const found=rowsFrom(refreshed).find((item:any)=>String(item.customer?.name||item.customer_name||"").includes("Local Smoke Test"));
  if(found){row=found;awb=findValue(found,/^awb$/i)?.value;}
 }
 if(!awb)throw new Error("NDR created but no AWB could be retrieved; safe response shape "+JSON.stringify(shape(created)));
 stage="single-AWB NDR lookup";
 const matching=await getNdr(key,"open",awb);if(matching.length)row=matching[0];
 stage="shipment GET";
 const shipment=await getShipment(key,awb);
 stage="pincode lookup";
 const pin=findValue(row,/^pincode$/i)?.value||findValue(shipment,/^pincode$/i)?.value;
 let pincodeStatus="not included in created NDR/shipment";
 if(pin){const result=await checkPincode(key,pin);pincodeStatus=String(result.serviceable??result.is_serviceable??result.available??result.status??"response received");}
 stage="local timeline ingest";
 const ingested=await ingestNdr(row,key,"en");
 stage="idempotent sandbox opt-out write";
 const write=await idempotentWrite(key,ingested.conversation.id,awb,"opt-out",{});
 stage="post-write shipment GET";
 const after=await getShipment(key,awb);
 console.log(JSON.stringify({
  result:"passed",tenant_created:true,credential_field_path:credential.path,credential_value:"[not displayed]",
  initial_open_ndr_count:firstRows.length,sandbox_ndr_created:true,shipment_read:true,
  pincode_check:pincodeStatus,idempotent_opt_out_write:write.status,retry_count:write.retryCount,
  post_write_shipment_read:true,final_tms_status:after.status||after.shipment?.status||"response received"
 },null,2));
}
main().catch(error=>{
 const status=typeof error?.status==="number"?error.status:undefined;
 console.error(JSON.stringify({result:"failed",stage,status:status??null,error_name:error?.name||"Error",details:status?"TMS returned HTTP "+status:"See local TMS client error; credentials and response bodies were suppressed."}));
 process.exitCode=1;
});
