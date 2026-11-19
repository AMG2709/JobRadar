import "server-only";
import type {ChatMessage} from "./chat-schema";
import type {searchChatJobs} from "./discovery";

export function formatChatJobs(result:Awaited<ReturnType<typeof searchChatJobs>>,message:string,history:ChatMessage[]){
 const arabic=/[\u0600-\u06ff]|\b(?:ana|3ay[ez]|shoghl|sho8l|dawar|masr|aywa)\b/iu.test([message,...history.filter(m=>m.role==="user").slice(-4).map(m=>m.content)].join(" "));
 const {roles,markets,unavailable,successful,failed,listings}=result;
 if(!roles.length)return arabic?"تمام، تحب تدور على شغل في مجال إيه؟ مثلاً Wireless / RAN أو NOC أو Automation.":"Which role should I search for? For example, Wireless / RAN, NOC or Automation.";
 if(!markets.length)return arabic?`البحث في ${unavailable.join("، ")||"الدول المطلوبة"} مش متوصل بمصدر وظائف حالياً. ضيف Jooble API key للدولة في JobRadar.`:`No job source is configured for ${unavailable.join(", ")||"the requested markets"}. Configure the regional Jooble key in JobRadar.`;
 if(!successful)return arabic?"مصدر الوظائف مش بيرد حالياً؛ جرّب البحث تاني بعد شوية.":"The job source is temporarily unavailable. Try the search again shortly.";
 const heading=arabic?`دورت على ${roles.join(" / ")} في ${markets.join("، ")}.`: `I searched for ${roles.join(" / ")} in ${markets.join(", ")}.`;
 const items=listings.map((j,i)=>{const overlap=j.why_fit.match(/Approved CV keywords also found: ([^.]+)\./)?.[1];return `${i+1}. ${j.title}\n${arabic?"الشركة":"Company"}: ${j.company||(arabic?"غير معلنة":"Not disclosed")} · ${j.location||j.country}\n${j.snippet.slice(0,300)}${j.snippet.length>300?"…":""}${overlap?`\n${arabic?"مهارات مشتركة مع الـ CV":"CV keyword matches"}: ${overlap}`:""}${j.salary?`\n${arabic?"الراتب":"Salary"}: ${j.salary}`:""}\n${j.url}`;});
 const body=items.length?(arabic?`لقيت ${items.length} فرص من Jooble، دي أنسب النتائج:\n\n`:`Found ${items.length} relevant Jooble listings:\n\n`)+items.join("\n\n"):(arabic?"ملقتش إعلانات حديثة مطابقة للبحث ده. ممكن نوسع المسميات أو الدول.":"No recent matching listings were found. We can widen the titles or markets.");
 const foot=[items.length?(arabic?"اتأكد من تفاصيل الإعلان وإنه لسه مفتوح قبل التقديم.":"Check the full posting and availability before applying."):"",failed?(arabic?"بعض عمليات البحث فشلت.":"Some source requests failed."):"",unavailable.length?(arabic?`دول مش متوصلة: ${unavailable.join("، ")}.`:`Unconfigured markets: ${unavailable.join(", ")}.`):""].filter(Boolean).join("\n");
 return [heading,body,foot].filter(Boolean).join("\n\n");
}
