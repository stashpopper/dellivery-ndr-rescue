"use client";
import {useEffect,useRef,useState} from "react";
import {useParams,useRouter} from "next/navigation";
import Link from "next/link";
import {Send,ArrowLeft,ShieldCheck} from "lucide-react";
export default function ChatSession(){
 const params=useParams<{id:string}>();const id=params.id;const router=useRouter();const [data,setData]=useState<any>(null);const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");const bottom=useRef<HTMLDivElement>(null);
 async function load(){const r=await fetch("/api/conversations/"+id);const j=await r.json();if(r.ok)setData(j);else setError(j.error||"Conversation not found.");}
 useEffect(()=>{load();},[id]);useEffect(()=>{bottom.current?.scrollIntoView({behavior:"smooth"});},[data?.messages?.length]);
 async function send(e?:React.FormEvent){e?.preventDefault();if(!message.trim()||busy)return;setBusy(true);setError("");const text=message;setMessage("");try{const r=await fetch("/api/conversations/"+id+"/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,role:"customer"})});const j=await r.json();if(!r.ok)throw new Error(j.error);await load();}catch(e){setError(e instanceof Error?e.message:"Message failed.");setMessage(text);}finally{setBusy(false);}}
 const c=data?.conversation;
 return <><div className="page-heading"><div><div className="eyebrow">Customer-facing test surface</div><h1>WhatsApp-style chat</h1><p>Simulated customer thread connected to the NDR agent and TMS write-back.</p></div><Link href="/chat" className="btn"><ArrowLeft size={13}/> New session</Link></div>
 {c?<div className="chat-layout"><div className="chat-head"><div><strong>{c.brand} · Delivery support</strong><small>{c.awb} · {c.reason_code.replaceAll("_"," ").toLowerCase()}</small></div><span className="pill green">{c.status}</span></div><div className="chat-messages">{data.messages?.map((m:any)=><div className={"bubble "+(m.role==="customer"?"customer":m.role==="agent"?"agent":"")} key={m.id}>{m.text}<span className="bubble-time">{m.role} · {new Date(m.created_at).toLocaleTimeString()}</span></div>)}<div ref={bottom}/></div><form className="chat-compose" onSubmit={send}><input className="input" value={message} onChange={e=>setMessage(e.target.value)} placeholder={c.opted_out?"This shipment is opted out":"Type a message…"} disabled={busy||c.opted_out}/><button type="submit" className="btn primary" disabled={busy||!message.trim()||c.opted_out}><Send size={16}/></button></form><div className="chat-info"><ShieldCheck size={13} style={{verticalAlign:"middle",marginRight:5}}/>No price promises. STOP immediately blocks automated follow-ups. One reminder maximum.</div>{error&&<div className="error" style={{padding:12}}>{error}</div>}</div>:<div className="form-card">Loading conversation…</div>}
 </>;
}
