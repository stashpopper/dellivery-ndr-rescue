import crypto from "node:crypto";
import {get,run,addTimeline} from "@/lib/db";
const BASE_URL=(process.env.TMS_BASE_URL||"https://d2fx6o52qv8n2b.cloudfront.net").replace(/\/+$/,"");
const WINDOW_MS=60_000,LIMIT=30;
const requestsByKey=new Map<string,number[]>(),retryCounts=new Map<string,number>();
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
export class TmsError extends Error{status:number;payload:unknown;retryable:boolean;constructor(message:string,status=0,payload:unknown=null,retryable=true){super(message);this.name="TmsError";this.status=status;this.payload=payload;this.retryable=retryable;}}
async function acquire(apiKey:string):Promise<void>{
 const id=crypto.createHash("sha256").update(apiKey).digest("hex").slice(0,16);
 while(true){const now=Date.now(),seen=(requestsByKey.get(id)||[]).filter(t=>now-t<WINDOW_MS);if(seen.length<LIMIT){seen.push(now);requestsByKey.set(id,seen);return;}await sleep(Math.max(50,WINDOW_MS-(now-seen[0])+10));}
}
function retryAfterMs(value:string|null):number|null{if(!value)return null;const seconds=Number(value);if(Number.isFinite(seconds))return Math.max(0,seconds*1000);const time=Date.parse(value);return Number.isNaN(time)?null:Math.max(0,time-Date.now());}
export function getLastRetryCount(idempotencyKey:string):number{return retryCounts.get(idempotencyKey)||0;}
export async function tmsRequest<T=any>(apiKey:string,path:string,init:RequestInit={}):Promise<T>{
 if(!apiKey)throw new TmsError("Missing TMS sandbox API key.",401,null,false);
 const headers=new Headers(init.headers);headers.set("Authorization","Bearer "+apiKey);
 if(init.body&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
 const idempotencyKey=headers.get("Idempotency-Key");if(idempotencyKey)retryCounts.set(idempotencyKey,0);
 for(let attempt=0;attempt<5;attempt++){
  await acquire(apiKey);
  try{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15_000);let response:Response;
   try{response=await fetch(BASE_URL+path,{...init,headers,signal:controller.signal,cache:"no-store"});}finally{clearTimeout(timer);}
   const raw=await response.text();let payload:unknown=raw;try{payload=raw?JSON.parse(raw):{};}catch{/* non-JSON response */}
   if(response.ok)return payload as T;
   const retryable=response.status===429||response.status>=500;
   if(retryable&&attempt<4){
    if(idempotencyKey)retryCounts.set(idempotencyKey,attempt+1);
    const hint=response.status===429?retryAfterMs(response.headers.get("Retry-After")):null;
    await sleep(hint??Math.min(8000,400*2**attempt+Math.floor(Math.random()*250)));continue;
   }
   throw new TmsError("TMS request failed with HTTP "+response.status,response.status,payload,retryable);
  }catch(error){
   if(error instanceof TmsError)throw error;
   if(attempt===4)throw new TmsError(error instanceof Error&&(error.name==="AbortError"||error.name==="TimeoutError")?"TMS request timed out after retries":"TMS connection dropped after retries",0,null,true);
   if(idempotencyKey)retryCounts.set(idempotencyKey,attempt+1);
   await sleep(Math.min(8000,400*2**attempt+Math.floor(Math.random()*250)));
  }
 }
 throw new TmsError("TMS request exhausted retries.");
}
export async function createSandboxTenant(name="Dellivery NDR Rescue local smoke test"):Promise<any>{
 const idempotencyKey=crypto.randomUUID();
 for(let attempt=0;attempt<5;attempt++){
  try{
   const response=await fetch(BASE_URL+"/v1/sandbox/tenants",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":idempotencyKey},body:JSON.stringify({name})});
   const raw=await response.text();let data:any;try{data=raw?JSON.parse(raw):{};}catch{data={raw};}
   if(response.ok)return data;
   const retryable=response.status===429||response.status>=500;
   if(!retryable||attempt===4)throw new TmsError("Sandbox tenant creation failed",response.status,data,retryable);
   const delay=response.status===429?retryAfterMs(response.headers.get("Retry-After")):null;
   await sleep(delay??Math.min(8000,400*2**attempt+Math.floor(Math.random()*250)));
  }catch(error){
   if(error instanceof TmsError)throw error;
   if(attempt===4)throw new TmsError("Sandbox tenant creation connection dropped after retries",0,null,true);
   await sleep(Math.min(8000,400*2**attempt+Math.floor(Math.random()*250)));
  }
 }
 throw new TmsError("Sandbox tenant creation exhausted retries.");
}
export async function getNdr(apiKey:string,status:"open"|"closed"="open",singleAwb?:string):Promise<any[]>{
 const allRows:any[]=[];let page=1,next:any=page;const seen=new Set<string>();
 while(next!==null&&next!==undefined){
  const current=typeof next==="number"?next:Number(next)||page;if(seen.has(String(current)))throw new TmsError("NDR pagination repeated page "+current,0,null,false);seen.add(String(current));
  const query=new URLSearchParams({status,page:String(current),per_page:"50"});if(singleAwb)query.set("awb",singleAwb);
  const result:any=await tmsRequest(apiKey,"/v1/ndr?"+query.toString());
  const rows=Array.isArray(result)?result:(result.ndr||result.events||result.data||result.items||result.results||[]);
  if(Array.isArray(rows))allRows.push(...rows);
  next=Object.prototype.hasOwnProperty.call(result,"next_page")?result.next_page:null;
  if(singleAwb||next===null||next===undefined)break;
  page=typeof next==="number"?next:page+1;
 }
 return allRows;
}
export async function getShipment(apiKey:string,awb:string):Promise<any>{return tmsRequest(apiKey,"/v1/shipments/"+encodeURIComponent(awb));}
export async function checkPincode(apiKey:string,pincode:string):Promise<any>{return tmsRequest(apiKey,"/v1/pincodes/"+encodeURIComponent(pincode));}
export async function createSandboxNdr(apiKey:string,body:{reason_code:string;language:string;customer_name:string}):Promise<any>{const key=crypto.createHash("sha256").update("sandbox-ndr"+canonicalJson(body)).digest("hex");return tmsRequest(apiKey,"/v1/sandbox/ndr",{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify(body)});}
export async function registerWebhook(apiKey:string,url:string):Promise<any>{const key=crypto.createHash("sha256").update("webhook"+url).digest("hex");return tmsRequest(apiKey,"/v1/webhooks",{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify({url})});}
export function canonicalJson(value:unknown):string{if(value===null||typeof value!=="object")return JSON.stringify(value);if(Array.isArray(value))return"["+value.map(canonicalJson).join(",")+"]";const obj=value as Record<string,unknown>;return"{"+Object.keys(obj).sort().map(k=>JSON.stringify(k)+":"+canonicalJson(obj[k])).join(",")+"}";}
export function createIdempotencyKey(conversationId:string,action:string,payload:unknown):string{return crypto.createHash("sha256").update(conversationId+action+canonicalJson(payload)).digest("hex");}
function shipmentReflects(shipment:any,action:string,payload:any):boolean{
 const text=JSON.stringify(shipment||{}).toLowerCase();
 if(action==="reattempt")return text.includes(String(payload.date).toLowerCase())&&text.includes(String(payload.slot).toLowerCase());
 if(action==="address")return text.includes(String(payload.pincode))&&(text.includes(String(payload.line1).toLowerCase())||text.includes(String(payload.landmark).toLowerCase()));
 if(action==="payment-mode")return text.includes("prepaid");
 if(action==="rto")return text.includes("rto")||text.includes(String(payload.reason||"").toLowerCase());
 if(action==="opt-out")return/opt.?out|unsubscribed|do_not_contact/.test(text);
 return false;
}
export async function idempotentWrite(apiKey:string,conversationId:string,awb:string,action:"reattempt"|"address"|"payment-mode"|"rto"|"opt-out",payload:any):Promise<{status:string;response:any;key:string;reconciled?:boolean;retryCount:number}>{
 const key=createIdempotencyKey(conversationId,action,payload),now=new Date().toISOString();
 const row=await get<any>("SELECT * FROM idempotency WHERE conversation_id=? AND action=? AND idempotency_key=?",[conversationId,action,key]);
 if(row?.status==="confirmed")return{status:"confirmed",response:row.response_json?JSON.parse(row.response_json):{},key,retryCount:Number(row.retry_count||0)};
 if(!row)await run("INSERT INTO idempotency(id,conversation_id,action,idempotency_key,payload_json,status,response_json,retry_count,created_at,updated_at) VALUES(?,?,?,?,?,'pending',NULL,0,?,?) ON CONFLICT(conversation_id,action,idempotency_key) DO NOTHING",[crypto.randomUUID(),conversationId,action,key,canonicalJson(payload),now,now]);
 await addTimeline(conversationId,awb,"TMS write attempt",{action,idempotency_key:key,status:row?.status||"pending",retry_count:Number(row?.retry_count||0)});
 const endpoint=action==="reattempt"?"/reattempt":action==="address"?"/address":action==="payment-mode"?"/payment-mode":action==="rto"?"/rto":"/opt-out";
 const url="/v1/shipments/"+encodeURIComponent(awb)+endpoint;
 try{
  if(row?.status==="pending"){
   try{const shipment=await getShipment(apiKey,awb);if(shipmentReflects(shipment,action,payload)){
    const response={reconciled:true,shipment};await run("UPDATE idempotency SET status='confirmed',response_json=?,updated_at=? WHERE idempotency_key=?",[JSON.stringify(response),new Date().toISOString(),key]);
    return{status:"confirmed",response,key,reconciled:true,retryCount:Number(row.retry_count||0)};
   }}catch{/* retry the exact same idempotency key below */}
  }
  const response=await tmsRequest(apiKey,url,{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify(payload)});
  const retryCount=getLastRetryCount(key);
  await run("UPDATE idempotency SET status='confirmed',response_json=?,retry_count=retry_count+?,updated_at=? WHERE idempotency_key=?",[JSON.stringify(response),retryCount+1,new Date().toISOString(),key]);
  return{status:"confirmed",response,key,retryCount};
 }catch(error){
  const err=error instanceof TmsError?error:new TmsError("TMS write failed"),retryCount=getLastRetryCount(key);
  if(err.status===0||err.status>=500){
   try{const shipment=await getShipment(apiKey,awb);if(shipmentReflects(shipment,action,payload)){
    const response={reconciled:true,shipment};await run("UPDATE idempotency SET status='confirmed',response_json=?,retry_count=retry_count+?,updated_at=? WHERE idempotency_key=?",[JSON.stringify(response),retryCount+1,new Date().toISOString(),key]);
    return{status:"confirmed",response,key,reconciled:true,retryCount};
   }}catch{/* reconciliation unavailable */}
  }
  await addTimeline(conversationId,awb,"TMS write failed",{action,idempotency_key:key,retry_count:retryCount+1,http_status:err.status});
  await run("UPDATE idempotency SET status='failed',retry_count=retry_count+?,updated_at=? WHERE idempotency_key=?",[retryCount+1,new Date().toISOString(),key]);
  throw err;
 }
}
