import type {Language} from "@/lib/language";
export function voiceScriptFor(language:Language):string{
 const scripts:Record<Language,string>={
  en:"Hello. We could not complete your delivery. Press 1 for a morning attempt tomorrow, 2 for afternoon, 3 for evening, or 9 to opt out.",
  hinglish:"Namaste. Delivery complete nahi ho paayi. Kal morning ke liye 1, afternoon ke liye 2, evening ke liye 3, ya opt-out ke liye 9 dabayein.",
  hi:"नमस्ते। आपकी डिलीवरी पूरी नहीं हो सकी। कल सुबह के लिए 1, दोपहर के लिए 2, शाम के लिए 3 या संदेश बंद करने के लिए 9 दबाएँ।",
  ta:"வணக்கம். உங்கள் டெலிவரி முடியவில்லை. நாளை காலை 1, மதியம் 2, மாலை 3 அல்லது விலக 9 அழுத்தவும்."
 };
 return scripts[language];
}
