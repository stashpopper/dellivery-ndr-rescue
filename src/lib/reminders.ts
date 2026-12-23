import crypto from "node:crypto";
import {all,run,addMessage,addTimeline,type ConversationRow} from "@/lib/db";
import {replyFor} from "@/lib/agent/localize";
import {voiceScriptFor} from "@/lib/agent/voice";
import {normalizeLanguage} from "@/lib/language";
export async function processDueReminders():Promise<number>{
 const minutes=Math.max(1,Number(process.env.REMINDER_AFTER_MINUTES||30));
 const cutoff=new Date(Date.now()-minutes*60_000).toISOString();
 const rows=await all<ConversationRow>("SELECT c.* FROM conversations c WHERE c.status='open' AND c.opted_out=0 AND c.human_takeover=0 AND c.reminder_sent_at IS NULL AND c.created_at<=? AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.role='customer') LIMIT 100",[cutoff]);
 let sent=0;
 for(const c of rows){
  const now=new Date().toISOString();
  const changed=await run("UPDATE conversations SET reminder_sent_at=?,updated_at=? WHERE id=? AND reminder_sent_at IS NULL AND opted_out=0 AND human_takeover=0",[now,now,c.id]);
  if(!changed.changes)continue;
  await addMessage(c.id,"assistant",replyFor(normalizeLanguage(c.language),"no_reply"));
  await addTimeline(c.id,c.awb,"reminder sent",{attempt:1,trigger:"scheduler"});sent++;
 }
 return sent;
}
export async function processDueVoiceFallbacks():Promise<number>{
 const minutes=Math.max(1,Number(process.env.REMINDER_AFTER_MINUTES||30));
 const cutoff=new Date(Date.now()-minutes*60_000).toISOString();
 const rows=await all<ConversationRow>("SELECT c.* FROM conversations c WHERE c.status='open' AND c.opted_out=0 AND c.human_takeover=0 AND c.reminder_sent_at IS NOT NULL AND c.reminder_sent_at<=? AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.role='customer' AND m.created_at>c.reminder_sent_at) AND NOT EXISTS (SELECT 1 FROM voice_fallbacks v WHERE v.conversation_id=c.id) LIMIT 100",[cutoff]);
 let triggered=0;
 for(const c of rows){
  const script=voiceScriptFor(normalizeLanguage(c.language)),now=new Date().toISOString();
  const inserted=await run("INSERT INTO voice_fallbacks(id,conversation_id,awb,script,status,triggered_at,selection) VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(conversation_id) DO NOTHING",[crypto.randomUUID(),c.id,c.awb,script,"queued",now]);
  if(!inserted.changes)continue;
  await addTimeline(c.id,c.awb,"voice fallback triggered",{trigger:"unanswered_reminder",script_preview:script,mode:"Web Speech API + DTMF simulation"});
  triggered++;
 }
 return triggered;
}
