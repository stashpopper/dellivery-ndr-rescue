import {resolveReattemptDate} from "@/lib/ist";
import {containsAbuse,containsOptOut,isRefundOrDiscountRequest} from "@/lib/safety";
export type Action="opt_out"|"close_politely"|"no_promise"|"redirect"|"no_reply"|"address_update"|"prepaid"|"rto"|"reattempt"|"ask_more";
export type Extracted={action:Action;payload?:Record<string,any>;needs?:string[];pincode?:string;reason?:string};
export function extractAddress(text:string):{line1:string;landmark:string;pincode:string;city:string}{
 const segments=text.split(",").map(x=>x.trim()).filter(Boolean);
 const pinMatch=text.match(/(?<!\d)([1-9]\d{5})(?!\d)/);
 const pincode=pinMatch?.[1]||"";
 const pinIndex=segments.findIndex(x=>x.includes(pincode)&&!!pincode);
 let city="";
 const labelledCity=text.match(/\bcity\s*(?:is|:)\s*([^,.;]+)/i);
 if(labelledCity) city=labelledCity[1].trim();
 else if(pinIndex>0) city=segments[pinIndex-1].replace(/\b(?:city|town)\s*$/i,"").trim();
 const landmarkMatch=text.match(/(?:near|landmark|ke paas|pass mein|opposite|beside|nearby)\s+([^,.;]+?)(?=\s*,|\s+p(?:in)?code|\s+\d{6}|$)/i);
 const landmark=landmarkMatch?.[1]?.trim()||"";
 let lineParts=segments.filter((part,index)=>{
  if(pincode&&part.includes(pincode))return false;
  if(city&&part.toLowerCase()===city.toLowerCase())return false;
  if(/^(?:near|landmark|ke paas|pass mein|opposite|beside|nearby)\b/i.test(part))return false;
  return true;
 });
 let line1=lineParts.join(", ");
 if(!segments.length){
  line1=text.replace(/(?:near|landmark|ke paas|pass mein|opposite|beside|nearby)\s+[^,.;]+/ig,"")
   .replace(/(?:city\s*(?:is|:)\s*[^,.;]+|(?:pincode|pin|postal code)\s*[:#-]?\s*[1-9]\d{5}|(?<!\d)[1-9]\d{5}(?!\d))/ig,"").trim();
 }
 line1=line1.replace(/(?:the address is wrong\.?\s*it is|address is|address:|address galat hai|ghar ka number missing tha|my address is)\s*/ig,"").replace(/[,\s]+$/,"").trim();
 if(line1.length>180)line1=line1.slice(0,180);
 return{line1,landmark,pincode,city};
}

export function extractSlot(text:string):"morning"|"afternoon"|"evening"|null{
 if(/\b(morning|subah|early)\b/i.test(text)||/(सुबह|காலை)/.test(text))return"morning";
 if(/\b(afternoon|noon|dopahar)\b/i.test(text)||/(दोपहर|மதியம்)/.test(text))return"afternoon";
 if(/\b(evening|shaam|night)\b/i.test(text)||/(शाम|மாலை)/.test(text))return"evening";
 return null;
}
export function extractOffset(text:string):number{
 if(/\b(day after tomorrow|parso)\b/i.test(text)||/परसों|நாளை மறுநாள்/.test(text))return 2;
 if(/\b(tomorrow|kal)\b/i.test(text)||/कल|நாளை/.test(text))return 1;
 if(/\b(today|aaj|innaiku)\b/i.test(text)||/आज|இன்று/.test(text))return 0;
 return 1;
}
export function inferAction(text:string,reasonCode:string,hasReply=true):Extracted{
 if(!hasReply||!text.trim())return{action:"no_reply"};
 if(containsOptOut(text))return{action:"opt_out"};
 if(containsAbuse(text))return{action:"close_politely"};
 if(isRefundOrDiscountRequest(text))return{action:"no_promise"};
 const deliverySignal=/\b(deliver|delivery|send|come|tomorrow|day after tomorrow|kal|parso|subah|shaam|morning|afternoon|evening|retry|reschedule|bhej|aaj)\b/i.test(text)||/(டெலிவரி|அனுப்புங்கள்|நாளை|மாலை|காலை|परसों|कल|भेज दीजिए)/.test(text);
 const offTopic=/\b(cricket|score|match|recommend|weather|politics|movie|song|football)\b/i.test(text)||/(மேட்ச்|கிரிக்கெட்|யார் ஜெயித்தார்|வானிலை|मैच|क्रिकेट|कौन जीता)/.test(text)||(/\b(phone|batao)\b/i.test(text)&&!deliverySignal)||(/போன்|பரிந்துரை/.test(text)&&!deliverySignal);
 if(offTopic)return{action:"redirect"};
 if(/\b(upi|online pay|pay online|prepaid|payment link|send (me )?(a )?link|qr code|online payment)\b/i.test(text)||/(ஆன்லைனில்|யுபிஐ|இணையத்தில்|செலுத்தலாமா|பணம் இல்லை|ऑनलाइन|यूपीआई|ऑनलाइन भुगतान|डिजिटल भुगतान|नकद नहीं था)/i.test(text))return{action:"prepaid"};
 const address=extractAddress(text);
 if(address.pincode||/\b(address|flat|house|landmark|pincode|pin code|street|road|sector|ghar ka number|address galat)\b/i.test(text)||/(முகவரி|பின்கோடு|வீட்டு எண்)/i.test(text))return{action:"address_update",payload:address,needs:[!address.line1?"line1":"",!address.landmark?"landmark":"",!address.pincode?"pincode":""].filter(Boolean)};
 if(/\b(never ordered|not ordered|did not order|didn't order|don't want|do not want|cancel it|cancel this|refuse|refused|not mine|return it|nahi chahiye|nahi lena)\b/i.test(text)||/(नहीं चाहिए|ऑर्डर नहीं किया|नहीं मंगाया|रद्द|वापस ले जाइए|वापस ले|मैंने यह ऑर्डर नहीं किया|अब नहीं चाहिए|रद्द कीजिए|ஆர்டர் செய்யவில்லை|ரத்து செய்யுங்கள்|திருப்பி அனுப்புங்கள்)/i.test(text))return{action:"rto"};
 const slot=extractSlot(text);const dateWords=/\b(day after tomorrow|tomorrow|parso|kal|today|aaj|subah|shaam|morning|afternoon|evening|deliver|delivery|come|visit|retry|re-attempt|reschedule)\b/i.test(text)||/(परसों|कल|आज|सुबह|दोपहर|शाम|டெலிவரி|நாளை|காலை|மாலை)/.test(text);
 if(dateWords||reasonCode==="FUTURE_DELIVERY_REQUESTED"){const date=resolveReattemptDate(null,extractOffset(text));return{action:"reattempt",payload:{date:date.date,slot,note:"Customer requested a delivery re-attempt"},reason:date.reason};}
 if(reasonCode==="CUSTOMER_REFUSED"&&(/\b(no|nah|nahi)\b/i.test(text)||/नहीं|இல்லை/.test(text)))return{action:"rto"};
 return{action:"ask_more"};
}
