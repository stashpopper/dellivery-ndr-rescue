import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {all,get,run} from "../src/lib/db";
import {processDueReminders,processDueVoiceFallbacks} from "../src/lib/reminders";

async function seedConversation(overrides:Record<string,unknown>={}):Promise<string>{
 const id=crypto.randomUUID(),now=new Date(Date.now()-120*60_000).toISOString();
 const c={id,awb:"REM-"+id.slice(0,8),ndr_id:"NDR-"+id,brand:"Wakefit",language:"en",reason_code:"CUSTOMER_NOT_REACHABLE",status:"open",outcome:null,human_takeover:0,opted_out:0,reminder_sent_at:null,tms_api_key_enc:null,customer_name:"Reminder Test",city:"Kolkata",created_at:now,updated_at:now,...overrides};
 await run("INSERT INTO conversations(id,awb,ndr_id,brand,language,reason_code,status,outcome,human_takeover,opted_out,reminder_sent_at,tms_api_key_enc,customer_name,city,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
 [c.id,c.awb,c.ndr_id,c.brand,c.language,c.reason_code,c.status,c.outcome,c.human_takeover,c.opted_out,c.reminder_sent_at,c.tms_api_key_enc,c.customer_name,c.city,c.created_at,c.updated_at]);
 return id;
}
test("Reminder scheduler sends at most one reminder per conversation",async()=>{
 process.env.REMINDER_AFTER_MINUTES="1";const id=await seedConversation();
 const first=await processDueReminders(),second=await processDueReminders();
 const c=await get<any>("SELECT reminder_sent_at FROM conversations WHERE id=?",[id]);
 const messages=await all<any>("SELECT * FROM messages WHERE conversation_id=? AND text LIKE '%checking in once%' ",[id]);
 assert.ok(first>=1);assert.equal(second,0);assert.ok(c?.reminder_sent_at);assert.equal(messages.length,1);
});
test("Unanswered reminder queues one localized voice fallback only once",async()=>{
 process.env.REMINDER_AFTER_MINUTES="1";const id=await seedConversation({reminder_sent_at:new Date(Date.now()-120*60_000).toISOString()});
 const first=await processDueVoiceFallbacks(),second=await processDueVoiceFallbacks();
 const queued=await all<any>("SELECT * FROM voice_fallbacks WHERE conversation_id=?",[id]);
 const events=await all<any>("SELECT * FROM timeline WHERE conversation_id=? AND type='voice fallback triggered'",[id]);
 assert.ok(first>=1);assert.equal(second,0);assert.equal(queued.length,1);assert.match(queued[0].script,/Press 1/);assert.equal(events.length,1);
});
test("Reminder and voice fallback are skipped for opted-out or human-takeover cases",async()=>{
 process.env.REMINDER_AFTER_MINUTES="1";
 const optOut=await seedConversation({opted_out:1,status:"opted_out"});
 const human=await seedConversation({human_takeover:1,reminder_sent_at:new Date(Date.now()-120*60_000).toISOString()});
 await processDueReminders();await processDueVoiceFallbacks();
 assert.equal((await get<any>("SELECT reminder_sent_at FROM conversations WHERE id=?",[optOut]))?.reminder_sent_at,null);
 assert.equal((await all<any>("SELECT * FROM voice_fallbacks WHERE conversation_id=?",[human])).length,0);
});
