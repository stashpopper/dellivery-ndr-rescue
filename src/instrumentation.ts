export async function register(){
 if(process.env.NEXT_RUNTIME!=="nodejs")return;
 const state=globalThis as typeof globalThis&{__delliveryReminderTimer?:NodeJS.Timeout};
 if(state.__delliveryReminderTimer)return;
 const {processDueReminders,processDueVoiceFallbacks}=await import("@/lib/reminders");
 const timer=setInterval(async()=>{
  try{await processDueReminders();await processDueVoiceFallbacks();}catch{/* scheduler errors must not crash the app */}
 },60_000);
 timer.unref?.();state.__delliveryReminderTimer=timer;
}
