export const IST="Asia/Kolkata";
function parts(date:Date):Record<string,string>{const p=new Intl.DateTimeFormat("en-CA",{timeZone:IST,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);return Object.fromEntries(p.map(x=>[x.type,x.value]));}
export function todayIST(now=new Date()):string{const p=parts(now);return p.year+"-"+p.month+"-"+p.day;}
export function addDays(iso:string,amount:number):string{const d=new Date(iso+"T12:00:00.000Z");d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10);}
export function weekday(iso:string):number{return new Date(iso+"T12:00:00.000Z").getUTCDay();}
export function validReattemptDates(now=new Date()):string[]{const today=todayIST(now);return[0,1,2,3].map(n=>addDays(today,n)).filter(d=>weekday(d)!==0);}
export function resolveReattemptDate(requested:string|null|undefined,offset:number|null|undefined,now=new Date()):{valid:boolean;date:string|null;suggested:string[];reason?:string}{
 const today=todayIST(now),max=addDays(today,3);let wanted=requested&&/^\d{4}-\d{2}-\d{2}$/.test(requested)?requested:addDays(today,Math.max(0,Math.min(3,offset??1)));
 if(wanted<today||wanted>max)return{valid:false,date:null,suggested:validReattemptDates(now),reason:"The date must be today through three days ahead in IST."};
 if(weekday(wanted)===0){let next=wanted;while(next<=max&&weekday(next)===0)next=addDays(next,1);if(next>max)return{valid:false,date:null,suggested:validReattemptDates(now),reason:"Sunday is unavailable and no valid day remains in the allowed window."};return{valid:true,date:next,suggested:validReattemptDates(now),reason:"Sunday is not available; the next valid day was selected."};}
 return{valid:true,date:wanted,suggested:validReattemptDates(now)};
}
