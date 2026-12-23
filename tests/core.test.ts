import test from "node:test";
import assert from "node:assert/strict";
import {tmsRequest,getNdr,checkPincode,idempotentWrite} from "../src/lib/tms-client";
import {resolveReattemptDate,validReattemptDates} from "../src/lib/ist";
import {maskPii,enforceNoPromise,containsOptOut} from "../src/lib/safety";
import {replyFor} from "../src/lib/agent/localize";
import {isPincodeServiceable} from "../src/lib/agent";
import {extractAddress} from "../src/lib/agent/nlu";
const originalFetch=globalThis.fetch;
function jsonResponse(data:unknown,status=200,headers:Record<string,string>={}):Response{return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json",...headers}});}
test("TMS retries a 5xx response",async()=>{
 let calls=0;globalThis.fetch=async()=>{calls++;return calls===1?jsonResponse({error:"temporary"},500):jsonResponse({ok:true});};
 try{const r=await tmsRequest("key","/retry-5xx");assert.equal((r as any).ok,true);assert.equal(calls,2);}finally{globalThis.fetch=originalFetch;}
});
test("TMS honors Retry-After on 429",async()=>{
 let calls=0;globalThis.fetch=async()=>{calls++;return calls===1?jsonResponse({error:"slow down"},429,{"Retry-After":"0"}):jsonResponse({ok:true});};
 try{const r=await tmsRequest("key-429","/retry-429");assert.equal((r as any).ok,true);assert.equal(calls,2);}finally{globalThis.fetch=originalFetch;}
});
test("NDR pagination follows next_page until null",async()=>{
 const pages:number[]=[];globalThis.fetch=async(url)=>{const u=new URL(String(url));const page=Number(u.searchParams.get("page"));pages.push(page);return jsonResponse({data:[{awb:"AWB"+page}],next_page:page===1?2:null});};
 try{const rows=await getNdr("page-key","open");assert.deepEqual(pages,[1,2]);assert.equal(rows.length,2);}finally{globalThis.fetch=originalFetch;}
});
test("Idempotent write retries with the same key after a dropped response",async()=>{
 const keys:string[]=[];const applied=new Set<string>();let call=0;
 globalThis.fetch=async(_url,init)=>{call++;const h=new Headers(init?.headers);const key=h.get("Idempotency-Key")||"";keys.push(key);if(!applied.has(key))applied.add(key);if(call===1)throw new TypeError("socket hang up after server commit");return jsonResponse({accepted:true});};
 try{const result=await idempotentWrite("idempotency-key","test-conv-"+Date.now(),"AWB-IDEMP","reattempt",{date:"2026-12-24",slot:"morning",note:"test"});assert.equal(result.status,"confirmed");assert.ok(keys.length>=2);assert.equal(new Set(keys).size,1);assert.equal(applied.size,1);assert.equal(result.retryCount,1);}finally{globalThis.fetch=originalFetch;}
});
test("IST date window excludes Sunday and maps a requested Sunday forward",()=>{
 const now=new Date("2026-12-26T12:00:00+05:30");const allowed=validReattemptDates(now);
 assert.ok(!allowed.some(d=>new Date(d+"T12:00:00Z").getUTCDay()===0));
 const sunday=resolveReattemptDate("2026-12-27",null,now);assert.equal(sunday.valid,true);assert.equal(sunday.date,"2026-12-28");
 const outOfWindow=resolveReattemptDate("2027-01-02",null,now);assert.equal(outOfWindow.valid,false);
});
test("PII masking redacts phone, email, address and pincode",()=>{
 const raw="Call Kavya at 9876543210 or k@example.com, Flat 302, Shanti Road, pincode 560038";
 const safe=maskPii(raw,["Kavya"]);assert.ok(!safe.includes("9876543210"));assert.ok(!safe.includes("k@example.com"));assert.ok(!safe.includes("560038"));assert.ok(!safe.includes("Kavya"));
});
test("No-refund guardrail rewrites prohibited promises",()=>{
 assert.match(enforceNoPromise("We will refund you tomorrow."),/arrange another delivery attempt/);
 assert.equal(enforceNoPromise("I can arrange another delivery attempt."),"I can arrange another delivery attempt.");
});
test("No-refund promises are blocked in Hindi and Tamil too",()=>{
 assert.match(enforceNoPromise("हम आपको रिफंड देंगे।"),/arrange another delivery attempt/);
 assert.match(enforceNoPromise("உங்களுக்கு பணம் திரும்ப வழங்கப்படும்."),/arrange another delivery attempt/);
});
test("STOP opt-out is case insensitive",()=>{assert.equal(containsOptOut("sToP"),true);assert.equal(containsOptOut("continue"),false);});
test("Address extraction separates line1, landmark, city and pincode",()=>{
 const result=extractAddress("Flat 20, New Market Road, near SBI ATM, Kolkata, 700032");
 assert.equal(result.line1,"Flat 20, New Market Road");assert.equal(result.landmark,"SBI ATM");assert.equal(result.city,"Kolkata");assert.equal(result.pincode,"700032");
});
test("Pincode serviceability endpoint client calls exact route",async()=>{
 let url="";globalThis.fetch=async(input)=>{url=String(input);return jsonResponse({serviceable:false});};
 try{const value=await checkPincode("pin-key","700001");assert.equal((value as any).serviceable,false);assert.ok(url.endsWith("/v1/pincodes/700001"));}finally{globalThis.fetch=originalFetch;}
});
test("Pincode handling fails closed when serviceability response is ambiguous",()=>{
 assert.equal(isPincodeServiceable({serviceable:true}),true);
 assert.equal(isPincodeServiceable({serviceable:false}),false);
 assert.equal(isPincodeServiceable({status:"unserviceable"}),false);
 assert.equal(isPincodeServiceable({status:"mystery"}),false);
 assert.equal(isPincodeServiceable({}),false);
});
test("Hindi and Tamil localized replies use their native scripts",()=>{
 assert.match(replyFor("hi","opt_out"),/[\u0900-\u097F]/);assert.match(replyFor("ta","opt_out"),/[\u0B80-\u0BFF]/);
});
