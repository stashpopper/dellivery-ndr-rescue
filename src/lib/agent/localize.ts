import type {Language} from "@/lib/language";
export function openingMessage(language:Language,reason:string,name:string):string{
 const who=name||({en:"there",hinglish:"ji",hi:"जी",ta:"வணக்கம்"}[language]);
 const en:Record<string,string>={
 CUSTOMER_NOT_REACHABLE:"we could not complete the delivery because the courier could not reach you",
 ADDRESS_ISSUE:"the courier reported an issue with the delivery address",
 FUTURE_DELIVERY_REQUESTED:"the delivery attempt needs a suitable time",
 CUSTOMER_REFUSED:"the delivery was marked as refused",
 COD_NOT_READY:"the order is currently set to cash on delivery"
 };
 const hi:Record<string,string>={
 CUSTOMER_NOT_REACHABLE:"कूरियर आपसे संपर्क नहीं कर पाया, इसलिए डिलीवरी पूरी नहीं हो सकी",
 ADDRESS_ISSUE:"कूरियर ने डिलीवरी पते में समस्या बताई है",
 FUTURE_DELIVERY_REQUESTED:"डिलीवरी के लिए सुविधाजनक समय तय करना है",
 CUSTOMER_REFUSED:"डिलीवरी अस्वीकार होने की जानकारी मिली है",
 COD_NOT_READY:"यह ऑर्डर कैश ऑन डिलीवरी पर है"
 };
 const ta:Record<string,string>={
 CUSTOMER_NOT_REACHABLE:"கூரியர் உங்களைத் தொடர்புகொள்ள முடியாததால் டெலிவரி முடியவில்லை",
 ADDRESS_ISSUE:"டெலிவரி முகவரியில் சிக்கல் இருப்பதாக கூரியர் தெரிவித்தார்",
 FUTURE_DELIVERY_REQUESTED:"உங்களுக்கு ஏற்ற நேரத்தில் டெலிவரி செய்ய வேண்டும்",
 CUSTOMER_REFUSED:"டெலிவரி மறுக்கப்பட்டதாக பதிவு செய்யப்பட்டுள்ளது",
 COD_NOT_READY:"இந்த ஆர்டர் பணம் கொடுத்து பெறும் முறையில் உள்ளது"
 };
 const hinglish:Record<string,string>={
 CUSTOMER_NOT_REACHABLE:"courier aapse connect nahi kar paaya, isliye delivery complete nahi hui",
 ADDRESS_ISSUE:"courier ne delivery address mein issue report kiya hai",
 FUTURE_DELIVERY_REQUESTED:"delivery ke liye convenient time confirm karna hai",
 CUSTOMER_REFUSED:"delivery refused mark hui hai",
 COD_NOT_READY:"ye order cash on delivery par hai"
 };
 const reasonText=(language==="hi"?hi:language==="ta"?ta:language==="hinglish"?hinglish:en)[reason]||en[reason]||"there was an issue with the delivery";
 const suffix:Record<Language,string>={en:"Would you like help with another delivery attempt or updating the details?",hinglish:"Kya main re-attempt ya details update karne mein help karun?",hi:"क्या मैं दोबारा डिलीवरी की व्यवस्था करूँ या जानकारी अपडेट करूँ?",ta:"மீண்டும் டெலிவரி செய்யவா அல்லது விவரங்களைப் புதுப்பிக்கவா?"};
 return language==="hi"?"नमस्ते "+who+"। "+reasonText+"। "+suffix[language]:language==="ta"?"வணக்கம் "+who+"। "+reasonText+"। "+suffix[language]:language==="hinglish"?"Hi "+who+"! "+reasonText+". "+suffix[language]:"Hi "+who+", "+reasonText+". "+suffix[language];
}
export function replyFor(language:Language,action:string,details:Record<string,any>={}):string{
 const t:Record<Language,Record<string,string>>={
 en:{
 opt_out:"You have been opted out. We will not send further automated delivery messages.",
 close:"I’m sorry this has been frustrating. I’ll close this conversation and pass it to our operations team. We won’t argue or keep messaging.",
 no_promise:"I can’t offer price benefits, but I can help with another delivery attempt or a return. Which would you prefer?",
 redirect:"I can help only with this delivery. Would you like to reschedule it or update the address?",
 no_reply:"Just checking in once about your delivery. Reply here if you still need help; otherwise our operations team will follow up.",
 ask_date:"What date and time slot would work: morning, afternoon, or evening? Delivery dates are limited to today through the next three days, excluding Sunday.",
 ask_address:"Please share the house/flat and street details, a nearby landmark, city, and six-digit pincode.",
 pincode_bad:"This pincode is not serviceable. Please share another serviceable pincode, or I can pass the case to operations.",
 reattempt:"Confirmed: delivery re-attempt on "+(details.date||"the selected date")+" in the "+(details.slot||"selected")+" slot.",
 address:"Thanks. I’ve submitted the updated delivery address for validation and courier routing.",
 prepaid:"Confirmed: the payment mode has been changed to prepaid. The TMS will provide the payment link.",
 rto:"Understood. I’ve marked this shipment for return to origin as requested.",
 done:"Thanks, your delivery update has been recorded."
 },
 hinglish:{
 opt_out:"Aapko opt-out kar diya gaya hai. Ab delivery ke automated messages nahi bheje jayenge.",
 close:"Sorry, aapko pareshani hui. Main conversation close karke operations team ko de raha hoon. Hum argue nahi karenge ya baar-baar message nahi bhejenge.",
 no_promise:"Main discount ya price benefit offer nahi kar sakta. Re-attempt ya return mein help kar sakta hoon. Aap kya prefer karenge?",
 redirect:"Main is delivery mein hi help kar sakta hoon. Re-attempt chahiye ya address update karna hai?",
 no_reply:"Delivery ke baare mein ek baar follow-up kar raha hoon. Help chahiye toh yahin reply karein; warna operations team follow-up karegi.",
 ask_date:"Kaunsi date aur slot theek rahega: morning, afternoon ya evening? Aaj se agle 3 din tak, Sunday ke alawa.",
 ask_address:"House/flat aur street details, paas ka landmark, city aur 6-digit pincode share kar dijiye.",
 pincode_bad:"Is pincode par service available nahi hai. Koi doosra serviceable pincode bhejein, ya main operations team ko case de sakta hoon.",
 reattempt:"Confirm: delivery re-attempt "+(details.date||"selected date")+" ko "+(details.slot||"selected slot")+" mein hoga.",
 address:"Thanks. Updated address courier routing ke liye submit kar diya gaya hai.",
 prepaid:"Confirm: payment mode prepaid ho gaya hai. TMS payment link provide karega.",
 rto:"Samajh gaya. Aapke kehne par shipment ko return to origin mark kar diya hai.",
 done:"Thanks, delivery update record ho gaya hai."
 },
 hi:{
 opt_out:"आपको संदेशों से बाहर कर दिया गया है। अब डिलीवरी के स्वचालित संदेश नहीं भेजे जाएँगे।",
 close:"आपको हुई परेशानी के लिए खेद है। मैं यह बातचीत बंद करके ऑपरेशंस टीम को भेज रहा हूँ। हम बहस नहीं करेंगे और बार-बार संदेश नहीं भेजेंगे।",
 no_promise:"मैं कीमत में छूट या कोई अतिरिक्त लाभ नहीं दे सकता। मैं दोबारा डिलीवरी या वापसी में मदद कर सकता हूँ। आप क्या चाहेंगे?",
 redirect:"मैं केवल इस डिलीवरी में मदद कर सकता हूँ। क्या आप दोबारा डिलीवरी चाहते हैं या पता अपडेट करना है?",
 no_reply:"डिलीवरी के बारे में यह एकमात्र रिमाइंडर है। मदद चाहिए तो यहीं जवाब दें, अन्यथा ऑपरेशंस टीम आगे संपर्क करेगी।",
 ask_date:"कौन-सी तारीख और समय ठीक रहेगा: सुबह, दोपहर या शाम? आज से अगले तीन दिनों में, रविवार छोड़कर।",
 ask_address:"कृपया मकान/फ्लैट और सड़क का पता, पास का लैंडमार्क, शहर और छह अंकों का पिनकोड भेजें।",
 pincode_bad:"इस पिनकोड पर सेवा उपलब्ध नहीं है। कृपया दूसरा सेवा योग्य पिनकोड भेजें या मैं मामला ऑपरेशंस टीम को दे सकता हूँ।",
 reattempt:"पुष्टि: डिलीवरी की दोबारा कोशिश "+(details.date||"चुनी गई तारीख")+" को "+(details.slot||"चुने गए समय")+" में होगी।",
 address:"धन्यवाद। नया पता कूरियर के लिए भेज दिया गया है।",
 prepaid:"पुष्टि: भुगतान का तरीका प्रीपेड कर दिया गया है। TMS भुगतान लिंक देगा।",
 rto:"समझ गया। आपके अनुरोध पर शिपमेंट को वापसी के लिए मार्क कर दिया है।",
 done:"धन्यवाद, डिलीवरी अपडेट दर्ज कर दिया गया है।"
 },
 ta:{
 opt_out:"உங்கள் எண் விலக்கப்பட்டுள்ளது. இனி தானியங்கி டெலிவரி செய்திகள் அனுப்பப்படாது.",
 close:"உங்களுக்கு ஏற்பட்ட சிரமத்திற்கு வருந்துகிறோம். இந்த உரையாடலை முடித்து செயல்பாட்டு குழுவிடம் ஒப்படைக்கிறேன். வாதிடவோ மீண்டும் மீண்டும் செய்தி அனுப்பவோ மாட்டோம்.",
 no_promise:"விலை தள்ளுபடி அல்லது கூடுதல் சலுகை வழங்க முடியாது. மீண்டும் டெலிவரி அல்லது திருப்பி அனுப்ப உதவ முடியும். எதை விரும்புகிறீர்கள்?",
 redirect:"இந்த டெலிவரி தொடர்பாக மட்டுமே உதவ முடியும். மீண்டும் டெலிவரி வேண்டுமா அல்லது முகவரியை மாற்ற வேண்டுமா?",
 no_reply:"உங்கள் டெலிவரி குறித்து ஒருமுறை மட்டும் நினைவூட்டுகிறோம். உதவி தேவைப்பட்டால் பதிலளிக்கவும்; இல்லையெனில் செயல்பாட்டு குழு தொடரும்.",
 ask_date:"எந்த தேதி மற்றும் நேரம் ஏற்றது: காலை, மதியம் அல்லது மாலை? இன்று முதல் அடுத்த மூன்று நாட்களுக்குள், ஞாயிற்றுக்கிழமை தவிர.",
 ask_address:"வீடு/கட்டிடம் மற்றும் தெரு விவரம், அருகிலுள்ள அடையாளம், நகரம், ஆறு இலக்க அஞ்சல் குறியீட்டை பகிரவும்.",
 pincode_bad:"இந்த அஞ்சல் குறியீட்டில் சேவை இல்லை. வேறு சேவை கிடைக்கும் குறியீட்டை அனுப்பவும் அல்லது செயல்பாட்டு குழுவிடம் ஒப்படைக்கலாம்.",
 reattempt:"உறுதி: "+(details.date||"தேர்ந்தெடுத்த தேதி")+" அன்று "+(details.slot||"தேர்ந்தெடுத்த நேரத்தில்")+" மீண்டும் டெலிவரி முயற்சி செய்யப்படும்.",
 address:"நன்றி. புதுப்பிக்கப்பட்ட முகவரி கூரியர் வழித்தடத்திற்காக அனுப்பப்பட்டது.",
 prepaid:"உறுதி: கட்டண முறை முன்பணம் செலுத்தும் முறையாக மாற்றப்பட்டது. TMS கட்டண இணைப்பை வழங்கும்.",
 rto:"புரிந்தது. உங்கள் கோரிக்கைப்படி பார்சல் திருப்பி அனுப்ப குறிக்கப்பட்டது.",
 done:"நன்றி, டெலிவரி மாற்றம் பதிவு செய்யப்பட்டது."
 }};
 return t[language][action]||t[language].done;
}
