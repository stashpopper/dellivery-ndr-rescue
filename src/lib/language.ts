export type Language="en"|"hinglish"|"hi"|"ta";
export function normalizeLanguage(code?:string|null):Language{const v=(code||"en").toLowerCase();if(v==="hi"||v==="hindi")return"hi";if(v==="ta"||v==="tamil")return"ta";if(v==="hinglish")return"hinglish";return"en";}
export function detectLanguage(text:string,fallback:Language="en"):Language{
 if(/^(stop|unsubscribe|opt\s?out)$/i.test(text.trim()))return fallback;
 if(/[\u0B80-\u0BFF]/.test(text))return"ta";
 if(/[\u0900-\u097F]/.test(text))return"hi";
 if(/\b(haan|nahi|nahin|ghar|kal|parso|aaj|bhaiya|pincode|paise|bhej|bhejo|bhejna|chahiye|theek hai|sahi hai|kar sakta|karungi|pagal|kyun|kyu|tum|log|bekaar|bekar|dimaag|mat khao|baar baar|discount do|toh|lunga|pehle|phir|band karo|accha|acchi|batao|match kaun jeeta|ab nahi|wapis|le jaiye|paise|nahi chahiye)\b/i.test(text))return"hinglish";
 if(/\b(the|this|that|please|delivery|address|tomorrow|today|can you|yes|no|not|want|payment|order|stop|refund|discount|phone)\b/i.test(text))return"en";
 return fallback;
}
export function languageLabel(language:Language):string{return({en:"English",hinglish:"Hinglish",hi:"Hindi",ta:"Tamil"})[language];}
