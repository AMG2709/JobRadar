import type {ChatMessage} from "./chat-schema";

// Only use the user's own messages to infer a follow-up, never model output.
const jobRequest=/\b(?:find|search(?: for)?|look(?:ing)? for|show(?: me)?|want|need|suggest|recommend)\b.{0,75}\b(?:jobs?|work|vacanc(?:y|ies)|positions?|opportunities)\b|\b(?:job search|job openings|available jobs|hiring now|open positions|vacancies|jobs in)\b|(?:عايز|عاوز|محتاج|دور|ابحث|هات|جيب|رشح|وريني|بدور).{0,45}(?:شغل|وظايف|وظائف|فرص)|\b(?:3ay[ez]|3aw[ez]|badawar|dawar|dawwar|hat|geb|geeb)\b.{0,55}\b(?:shoghl|sho8l|shoql|jobs?|work|waza[ei]f)\b/iu;
const career=/\b(?:cv|resume|career|job|jobs|interview|application|applications|cover letter|my experience|my skills|my profile|my background|salary|vacancies)\b|سيرتي|الوظايف|الوظائف|وظايفي|وظائفي|خبرتي|مهاراتي|السي في|سي في|شغل|وظيفة|وظايف|وظائف|مقابلة|مرتب|\b(?:shoghl|sho8l|waza[ei]f|mo2abla)\b/iu;
const advice=/\b(?:what is|what are|explain|how (?:do|does|can|to)|learn|study|prepare|interview|difference|meaning|cv|resume|cover letter|salary)\b|يعني ايه|يعني إيه|اشرح|ازاي|إزاي|مذاكرة|مقابلة|مرتب|السي في/iu;
const families:[RegExp,string[]][]=[
 [/\b(?:wireless|ran|radio access|rf|radio frequency|radio network|rf engineer|راديو)\b|شبكات لاسلكية/iu,["RAN Engineer","Wireless Engineer","RF Engineer"]],
 [/\b(?:noc|network operations|service assurance)\b/iu,["NOC Engineer","Network Operations Engineer"]],
 [/\b(?:incident|problem management|major incident)\b/iu,["Incident Manager","Problem Manager"]],
 [/\b(?:automation|automate|scripting)\b/iu,["Automation Engineer","Telecom Automation Engineer"]],
 [/\b(?:core|ims|cs\/ps)\b/iu,["Core Network Engineer","IMS Engineer"]],
 [/\b(?:transmission|microwave|fiber|fibre)\b/iu,["Transmission Engineer","Microwave Engineer"]],
 [/\b(?:telecom(?:munications)?|communications engineer)\b|اتصالات/iu,["Telecom Engineer","RAN Engineer","NOC Engineer"]],
 [/\b(?:project management|project manager)\b/iu,["Project Manager"]],
 [/\b(?:software|developer|programmer)\b/iu,["Software Engineer","Software Developer"]],
];
const marketPatterns:[RegExp,string][]=[[/\b(?:egypt|cairo|masr|eg)\b|مصر|القاهرة/iu,"Egypt"],[/\b(?:uae|dubai|abu dhabi|emirates)\b|الإمارات|دبي/iu,"United Arab Emirates"],[/\b(?:ksa|saudi|riyadh|jeddah)\b|السعودية|الرياض/iu,"Saudi Arabia"],[/\b(?:germany|berlin)\b|ألمانيا/iu,"Germany"],[/\b(?:uk|united kingdom|london)\b|بريطانيا/iu,"United Kingdom"],[/\beurope\b|أوروبا/iu,"Europe"]];
const rolesIn=(s:string)=>{
 const known=families.find(([r])=>r.test(s))?.[1];if(known)return known;
 // Accept ordinary role titles outside the telecom taxonomy, without sending entire messages.
 const candidate=s.trim().replace(/^(?:find|search for|show me|i want|i need)\s+(?:me\s+)?(?:a\s+)?/i,"").replace(/\s+(?:jobs?|positions?|vacancies)(?:\s+in\s+[a-z ]+)?[?.!]*$/i,"");
 return /^(?:[a-z][a-z -]{0,55}\s)?(?:engineer|analyst|developer|manager|accountant|designer|architect|consultant|technician|specialist|coordinator|recruiter|nurse|teacher)$/i.test(candidate)&&candidate.split(/\s+/).length<=5?[candidate]:[];
};
const marketsIn=(s:string)=>marketPatterns.filter(([r])=>r.test(s)).map(([,name])=>name);
export function chatIntent(message:string,history:ChatMessage[]=[]){
 const previous=history.filter(m=>m.role==="user").slice(-4).map(m=>m.content);
 const short=message.trim().split(/\s+/).length<=7;
 const role=rolesIn(message),markets=marketsIn(message);
 const directSearch=jobRequest.test(message)&&!/^(?:what is|what are|how (?:do|does|can|to)|explain|يعني|اشرح|ازاي|إزاي)(?:\s|$)/iu.test(message.trim());
 const explicit=directSearch;
 // A role/location clarification inherits an ongoing search, but general questions do not.
 const clarification=short&&!advice.test(message)&&(role.length>0||markets.length>0||/^(?:yes|ok|okay|اه|أه|تمام|aywa|ah|ايوه|أيوه)$/iu.test(message.trim()));
 const ongoing=previous.some(s=>jobRequest.test(s)&&!/^(?:what is|what are|how (?:do|does|can|to)|explain)\b/iu.test(s.trim()));
 const search=explicit||(clarification&&ongoing);
 const priorRoles=previous.slice().reverse().map(rolesIn).find(r=>r.length)??[];
 const priorMarkets=previous.slice().reverse().map(marketsIn).find(r=>r.length)??[];
 return {search,career:search||career.test(message)||(short&&clarification&&previous.some(s=>career.test(s))),roles:role.length?role:search?priorRoles:[],markets:markets.length?markets:search?priorMarkets:[]};
}
