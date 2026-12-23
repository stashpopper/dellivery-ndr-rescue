import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Database from "better-sqlite3";
import {Pool} from "pg";
export type ConversationRow={id:string;awb:string;ndr_id:string;brand:string;language:string;reason_code:string;status:string;outcome:string|null;human_takeover:number;opted_out:number;reminder_sent_at:string|null;tms_api_key_enc:string|null;customer_name:string;city:string;created_at:string;updated_at:string};
export type MessageRow={id:string;conversation_id:string;role:string;text:string;created_at:string};
export type TimelineRow={id:string;conversation_id:string;awb:string;type:string;detail_json:string;created_at:string};
type DbGlobal=typeof globalThis&{__delliverySqlite?:Database.Database;__delliveryPg?:Pool;__delliveryReady?:Promise<void>};
const g=globalThis as DbGlobal;const dbUrl=process.env.DATABASE_URL||"file:./data/dellivery.db";const isPostgres=dbUrl.startsWith("postgres://")||dbUrl.startsWith("postgresql://");
function sqlite():Database.Database{
 if(!g.__delliverySqlite){const raw=dbUrl.startsWith("file:")?dbUrl.slice(5):dbUrl;const file=path.isAbsolute(raw)?raw:path.resolve(process.cwd(),raw);fs.mkdirSync(path.dirname(file),{recursive:true});const instance=new Database(file);instance.pragma("journal_mode=WAL");instance.pragma("foreign_keys=ON");g.__delliverySqlite=instance;}return g.__delliverySqlite;
}
function pg():Pool{if(!g.__delliveryPg)g.__delliveryPg=new Pool({connectionString:dbUrl,max:5,ssl:process.env.PGSSLMODE==="require"?{rejectUnauthorized:false}:undefined});return g.__delliveryPg;}
function pgSql(sql:string):string{let i=0;return sql.replace(/\?/g,()=>"$"+(++i));}
const schema=[
"CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, awb TEXT NOT NULL, ndr_id TEXT NOT NULL, brand TEXT NOT NULL, language TEXT NOT NULL, reason_code TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', outcome TEXT, human_takeover INTEGER NOT NULL DEFAULT 0, opted_out INTEGER NOT NULL DEFAULT 0, reminder_sent_at TEXT, tms_api_key_enc TEXT, customer_name TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
"CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status)",
"CREATE INDEX IF NOT EXISTS idx_conversations_brand ON conversations(brand)",
"CREATE INDEX IF NOT EXISTS idx_conversations_awb ON conversations(awb)",
"CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL)",
"CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id,created_at)",
"CREATE TABLE IF NOT EXISTS timeline (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, awb TEXT NOT NULL, type TEXT NOT NULL, detail_json TEXT NOT NULL, created_at TEXT NOT NULL)",
"CREATE INDEX IF NOT EXISTS idx_timeline_awb ON timeline(awb,created_at)",
"CREATE TABLE IF NOT EXISTS idempotency (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, action TEXT NOT NULL, idempotency_key TEXT NOT NULL, payload_json TEXT NOT NULL, status TEXT NOT NULL, response_json TEXT, retry_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(conversation_id,action,idempotency_key))",
"CREATE TABLE IF NOT EXISTS brands (name TEXT PRIMARY KEY, tone TEXT NOT NULL DEFAULT 'friendly', allowed_actions TEXT NOT NULL DEFAULT '[\"reattempt\",\"address\",\"prepaid\",\"rto\"]', supported_languages TEXT NOT NULL DEFAULT '[\"en\",\"hinglish\",\"hi\",\"ta\"]', updated_at TEXT NOT NULL)",
"CREATE TABLE IF NOT EXISTS pii_vault (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, token TEXT NOT NULL, value_enc TEXT NOT NULL, created_at TEXT NOT NULL)",
"CREATE TABLE IF NOT EXISTS voice_fallbacks (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL UNIQUE, awb TEXT NOT NULL, script TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', triggered_at TEXT NOT NULL, selection TEXT)"
];
async function init():Promise<void>{
 if(!g.__delliveryReady)g.__delliveryReady=(async()=>{
  if(isPostgres){for(const s of schema)await pg().query(s);}else{const db=sqlite();for(const s of schema)db.exec(s);}
  const pack=path.join(process.cwd(),"data","pilot_pack","ndr_events.jsonl");
  if(fs.existsSync(pack)){const names=new Set<string>();for(const line of fs.readFileSync(pack,"utf8").split(/\r?\n/)){if(!line.trim())continue;try{names.add(String(JSON.parse(line).brand||""));}catch{/* invalid source row */}}
   for(const name of names)if(name){const now=new Date().toISOString(),allowed=JSON.stringify(["reattempt","address","prepaid","rto"]),langs=JSON.stringify(["en","hinglish","hi","ta"]);
    if(isPostgres)await pg().query("INSERT INTO brands(name,tone,allowed_actions,supported_languages,updated_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(name) DO NOTHING",[name,"friendly",allowed,langs,now]);
    else sqlite().prepare("INSERT INTO brands(name,tone,allowed_actions,supported_languages,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(name) DO NOTHING").run(name,"friendly",allowed,langs,now);
   }
  }
 })();await g.__delliveryReady;
}
export async function all<T=Record<string,unknown>>(sql:string,params:unknown[]=[]):Promise<T[]>{await init();if(isPostgres)return(await pg().query(pgSql(sql),params)).rows as T[];return sqlite().prepare(sql).all(...params) as T[];}
export async function get<T=Record<string,unknown>>(sql:string,params:unknown[]=[]):Promise<T|undefined>{return(await all<T>(sql,params))[0];}
export async function run(sql:string,params:unknown[]=[]):Promise<{changes:number}>{await init();if(isPostgres){const r=await pg().query(pgSql(sql),params);return{changes:r.rowCount||0};}return{changes:sqlite().prepare(sql).run(...params).changes};}
export async function addTimeline(conversationId:string,awb:string,type:string,detail:unknown):Promise<void>{await run("INSERT INTO timeline(id,conversation_id,awb,type,detail_json,created_at) VALUES(?,?,?,?,?,?)",[crypto.randomUUID(),conversationId,awb,type,JSON.stringify(detail??{}),new Date().toISOString()]);}
export async function addMessage(conversationId:string,role:string,text:string):Promise<MessageRow>{const row={id:crypto.randomUUID(),conversation_id:conversationId,role,text,created_at:new Date().toISOString()};await run("INSERT INTO messages(id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)",[row.id,row.conversation_id,row.role,row.text,row.created_at]);return row;}
const keyMaterial=()=>{const secret=process.env.APP_ENCRYPTION_KEY;if(!secret)throw new Error("APP_ENCRYPTION_KEY is required to persist TMS credentials.");return crypto.createHash("sha256").update(secret).digest();};
export function encryptSecret(value:string):string{const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",keyMaterial(),iv),body=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return[iv.toString("base64"),cipher.getAuthTag().toString("base64"),body.toString("base64")].join(".");}
export function decryptSecret(value:string|null|undefined):string|null{if(!value)return null;try{const[iv64,tag64,body64]=value.split("."),decipher=crypto.createDecipheriv("aes-256-gcm",keyMaterial(),Buffer.from(iv64,"base64"));decipher.setAuthTag(Buffer.from(tag64,"base64"));return Buffer.concat([decipher.update(Buffer.from(body64,"base64")),decipher.final()]).toString("utf8");}catch{return null;}}
export async function getConversation(id:string):Promise<ConversationRow|undefined>{return get<ConversationRow>("SELECT * FROM conversations WHERE id=?",[id]);}
export async function listMessages(id:string):Promise<MessageRow[]>{return all<MessageRow>("SELECT * FROM messages WHERE conversation_id=? ORDER BY created_at ASC",[id]);}
export async function listTimeline(id:string):Promise<TimelineRow[]>{return all<TimelineRow>("SELECT * FROM timeline WHERE conversation_id=? ORDER BY created_at ASC",[id]);}
