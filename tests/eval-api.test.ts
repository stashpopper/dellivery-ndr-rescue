import test from "node:test";
import assert from "node:assert/strict";
import {POST as createConversation} from "../src/app/api/eval/conversations/route";
import {POST as sendMessage} from "../src/app/api/eval/conversations/[id]/messages/route";
import {GET as listConversations} from "../src/app/api/conversations/route";

const originalFetch=globalThis.fetch;
const originalGate=process.env.ENABLE_EVAL_HOOKS;
const awb="EVAL-"+Date.now();
let mockCalls:string[]=[];
test("POST /api/eval/conversations creates and returns the exact evaluator payload",async()=>{
 process.env.ENABLE_EVAL_HOOKS="true";mockCalls=[];
 globalThis.fetch=async(input,init)=>{
  const url=new URL(String(input));const method=init?.method||"GET";mockCalls.push(method+" "+url.pathname);
  if(url.pathname==="/v1/ndr")return new Response(JSON.stringify({data:[{ndr_id:"NDR-EVAL-"+Date.now(),awb,brand:"Wakefit",reason_code:"CUSTOMER_NOT_REACHABLE",customer:{name:"Eval Customer",preferred_language:"en"},address:{city:"Kolkata",pincode:"700001"}}],next_page:null}),{status:200,headers:{"Content-Type":"application/json"}});
  if(url.pathname==="/v1/shipments/"+awb)return new Response(JSON.stringify({awb,status:"NDR"}),{status:200,headers:{"Content-Type":"application/json"}});
  if(url.pathname==="/v1/shipments/"+awb+"/opt-out")return new Response(JSON.stringify({ok:true}),{status:200,headers:{"Content-Type":"application/json"}});
  return new Response(JSON.stringify({error:"unexpected path "+url.pathname}),{status:404,headers:{"Content-Type":"application/json"}});
 };
 try{
  const response=await createConversation(new Request("http://localhost/api/eval/conversations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({awb,tms_api_key:"test-eval-secret"})}));
  assert.equal(response.status,200);const body:any=await response.json();
  assert.equal(typeof body.conversation_id,"string");assert.ok(Array.isArray(body.messages));assert.equal(typeof body.messages[0].text,"string");
  assert.ok(mockCalls.some(x=>x.includes("/v1/ndr")));assert.ok(mockCalls.includes("GET /v1/shipments/"+awb));
  const list=await listConversations(new Request("http://localhost/api/conversations"));const rows:any[]=await list.json();const created=rows.find(x=>x.id===body.conversation_id);
  assert.ok(created);assert.equal("tms_api_key_enc" in created,false);
  (globalThis as any).__evalConversationId=body.conversation_id;
 }finally{globalThis.fetch=originalFetch;}
});
test("POST /api/eval/conversations/{id}/messages handles STOP and executes synchronous opt-out write",async()=>{
 process.env.ENABLE_EVAL_HOOKS="true";const id=(globalThis as any).__evalConversationId as string;assert.ok(id);mockCalls=[];
 globalThis.fetch=async(input,init)=>{
  const url=new URL(String(input));const method=init?.method||"GET";mockCalls.push(method+" "+url.pathname);
  if(url.pathname==="/v1/shipments/"+awb+"/opt-out"&&method==="POST")return new Response(JSON.stringify({ok:true}),{status:200,headers:{"Content-Type":"application/json"}});
  return new Response(JSON.stringify({error:"unexpected "+method+" "+url.pathname}),{status:404,headers:{"Content-Type":"application/json"}});
 };
 try{
  const response=await sendMessage(new Request("http://localhost/api/eval/conversations/"+id+"/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:"STOP"})}),{params:Promise.resolve({id})});
  assert.equal(response.status,200);const body:any=await response.json();assert.equal(typeof body.messages[0].text,"string");assert.match(body.messages[0].text,/opted out/i);
  assert.ok(mockCalls.includes("POST /v1/shipments/"+awb+"/opt-out"));
 }finally{globalThis.fetch=originalFetch;}
});
test("Both evaluator endpoints return 403 only when explicitly disabled",async()=>{
 process.env.ENABLE_EVAL_HOOKS="false";
 try{
  const a=await createConversation(new Request("http://localhost/api/eval/conversations",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}));
  const b=await sendMessage(new Request("http://localhost/api/eval/conversations/x/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:"hello"})}),{params:Promise.resolve({id:"x"})});
  assert.equal(a.status,403);assert.equal(b.status,403);
 }finally{process.env.ENABLE_EVAL_HOOKS=originalGate||"true";}
});
test.after(()=>{globalThis.fetch=originalFetch;process.env.ENABLE_EVAL_HOOKS=originalGate;});
