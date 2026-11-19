import {NextRequest} from "next/server";
import {z} from "zod";
import {getMember} from "@/lib/auth/session";
import {sameOrigin} from "@/lib/auth/forms";
import {json,smallJson} from "@/lib/auth/json";
import {createUserClient,createPrivilegedClient} from "@/lib/supabase/server";
import {chatAction,type ChatMessage} from "@/lib/chat-schema";
import {chatReply,simpleClockReply,simpleGreetingReply,simpleIdentityReply} from "@/lib/chat-ai";
import {excerptSchema,cvLines,looksSensitive,MAX_PDF} from "@/lib/cv-schema";
import {extractPdf} from "@/lib/pdf-text";
import {GeminiError,geminiConfig} from "@/lib/gemini";
import {providerMessage} from "@/lib/job-ai";
import {chatIntent} from "@/lib/chat-intent";
import {searchChatJobs} from "@/lib/discovery";
import {formatChatJobs} from "@/lib/chat-job-answer";
export const runtime="nodejs";export const maxDuration=90;
export async function GET(request:NextRequest){
 const member=await getMember();if(!member?.onboarded)return json({error:"Sign in again."},401);
 try{const user=await createUserClient();const id=request.nextUrl.searchParams.get("thread");
 if(!id){const t=await user.from("chat_threads").select("id,title,updated_at").eq("owner_id",member.id).order("updated_at",{ascending:false}).limit(50);if(t.error)throw new Error();return json({threads:t.data,configured:!!geminiConfig()});}
 if(!z.uuid().safeParse(id).success)return json({error:"Invalid conversation."},400);
 const t=await user.from("chat_threads").select("id").eq("owner_id",member.id).eq("id",id).maybeSingle();if(!t.data)return json({error:"Conversation not found."},404);
 const m=await user.from("chat_messages").select("id,role,content,created_at").eq("owner_id",member.id).eq("thread_id",id).in("role",["user","assistant"]).order("created_at").order("id").limit(300);if(m.error)throw new Error();return json({messages:m.data});
 }catch{return json({error:"Unable to load chats. Check the Stage 8 migration."},503);}
}
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return json({error:"Request blocked."},403);
 const member=await getMember();if(!member?.onboarded)return json({error:"Sign in again."},401);
 const parsed=chatAction.safeParse(await smallJson(request,7200000));if(!parsed.success)return json({error:"Check your message, file size and consent."},400);
 const input=parsed.data,owner=member.id;
 try{const user=await createUserClient(),admin=createPrivilegedClient();
 if(input.action==="create"){const r=await admin.rpc("jobradar_create_chat",{p_owner:owner});return r.error||!r.data?json({error:"Could not create a chat. Check migration or delete an unused chat (50 maximum)."},409):json({id:r.data});}
 const t=await user.from("chat_threads").select("id,updated_at").eq("owner_id",owner).eq("id",input.threadId).maybeSingle();if(!t.data)return json({error:"Conversation not found."},404);
 if(input.action==="delete"){const r=await admin.from("chat_threads").delete().eq("owner_id",owner).eq("id",t.data.id);return r.error?json({error:"Could not delete chat."},503):json({ok:true});}
 const prior=await user.from("chat_messages").select("id,role,content,created_at").eq("owner_id",owner).eq("thread_id",t.data.id).in("role",["user","assistant"]).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(24);if(prior.error)throw new Error();
 const history=(prior.data as ChatMessage[]).reverse(),intent=chatIntent(input.message,history);
 let attachment:{text?:string;image?:{mime:string;data:string}}|undefined;
 if(input.attachment){const {mime,data}=input.attachment;const bytes=Buffer.from(data,"base64");if(bytes.toString("base64")!==data||bytes.length>MAX_PDF)return json({error:"Invalid file or file larger than 5 MB."},400);
 try{if(mime==="application/pdf"){const doc=await extractPdf(new Uint8Array(bytes));if(doc.text.length>45000)return json({error:"File text exceeds 45,000 characters. Select a shorter PDF."},400);attachment={text:doc.text};}
 else if(mime==="text/plain"){const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);if(text.length>45000||text.includes("\0"))return json({error:"Use a UTF-8 text file under 45,000 characters."},400);attachment={text};}
 else{const png=mime==="image/png"&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpg=mime==="image/jpeg"&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;if(!png&&!jpg||bytes.length>2100000)return json({error:"Use a valid PNG or JPEG under 2 MB."},400);attachment={image:{mime,data}};}}catch{return json({error:"File could not be read. Use an unlocked text-based PDF or valid image."},422);}}
 let context:unknown=null;const approvals:{id:string;ai_approved_at:string}[]=[];
 let prefsForSearch:{target_titles:string[];ranked_countries:string[];avoided_companies:string[]}|null=null,cvForSearch="";
 if(input.useContext){const [prefs,docs,discoveries,statuses]=await Promise.all([
 user.from("preferences").select("target_titles,ranked_countries,seniority,work_modes,avoided_companies").eq("owner_id",owner).maybeSingle(),
 user.from("cv_documents").select("id,ai_excerpt,ai_approved_at,extracted_text").eq("owner_id",owner).eq("active",true).eq("upload_state","ready").not("ai_approved_at","is",null).limit(10),
 user.from("suggested_jobs").select("title,company,location,country,url,score,why_fit,salary,provider_updated_at,snippet,source,last_seen_at").eq("owner_id",owner).neq("source","").gte("last_seen_at",new Date(Date.now()-14*86400000).toISOString()).order("score",{ascending:false}).limit(20),
 user.from("application_statuses").select("job_id,status,applied_at, jobs(title,company)").eq("owner_id",owner).limit(30)]);
 if([prefs,docs,discoveries,statuses].some(r=>r.error))throw new Error("context");
 const lines=docs.data!.flatMap(d=>{const p=excerptSchema.safeParse(d.ai_excerpt);const current=cvLines(d.extracted_text??"");if(!p.success||p.data.some(l=>looksSensitive(l.text,member.displayName)||!current.some(c=>c.line===l.line&&c.text===l.text)))return [];approvals.push({id:d.id,ai_approved_at:d.ai_approved_at});return p.data;}).slice(0,150);
 prefsForSearch=prefs.data;cvForSearch=lines.map(l=>l.text).join(" ");
 context={preferences:prefs.data,approved_cv_lines:lines,saved_discovered_jobs:discoveries.data,application_statuses:statuses.data};}
 const localAnswer=!attachment?(simpleGreetingReply(input.message)??simpleClockReply(input.message)??simpleIdentityReply(input.message)):null;
 if(!localAnswer){const q=await user.rpc("consume_ai_quota");if(q.error)return json({error:"Unable to check AI quota. Try again shortly.",retryAfter:60},503);if(!q.data?.allowed)return json({error:"JobRadar request limit reached.",retryAfter:q.data?.retry_after??60},429);}
 const answer=localAnswer??(intent.search&&!attachment?formatChatJobs(await searchChatJobs({owner_id:owner,target_titles:intent.roles.length?intent.roles:prefsForSearch?.target_titles??[],ranked_countries:prefsForSearch?.ranked_countries??["Egypt"],avoided_companies:prefsForSearch?.avoided_companies??[]},cvForSearch,intent.markets),input.message,history):await chatReply(history,input.message,context,attachment));
 if(approvals.length){const a=await user.from("cv_documents").select("id,ai_approved_at").eq("owner_id",owner).in("id",approvals.map(v=>v.id));if(a.error||approvals.some(v=>a.data?.find(x=>x.id===v.id)?.ai_approved_at!==v.ai_approved_at))return json({error:"CV approval changed while replying. Please retry."},409);}
 const stored=input.message+(input.attachment?"\n\n[Attachment was provided for this turn; original file not stored.]":"");
 const saved=await admin.rpc("jobradar_append_chat",{p_owner:owner,p_thread:t.data.id,p_expected:t.data.updated_at,p_user:stored,p_answer:answer});if(saved.error||!saved.data)return json({error:"Conversation changed or reached its limit. Refresh or start a new chat."},409);
 return json({answer});
 }catch(e){if(e instanceof GeminiError){console.warn("[assistant] Gemini request failed:",e.code);return json({error:e.code==="rate_limit"?"Gemini quota or rate limit reached.":e.code==="provider_503"?"Gemini is temporarily overloaded. Your message is kept; please retry.":providerMessage(e.code),retryAfter:e.temporary?Math.max(15,e.retryAfter):0},e.code==="rate_limit"?429:503);}return json({error:"Assistant temporarily unavailable. Check migration and try again."},503);}
}
