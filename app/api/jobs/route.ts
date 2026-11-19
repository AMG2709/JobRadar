import { NextRequest } from "next/server";
import { z } from "zod";
import { getMember } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/auth/forms";
import { json,smallJson } from "@/lib/auth/json";
import { createUserClient,createPrivilegedClient } from "@/lib/supabase/server";
import { jobActionSchema,sanitizePosting,fitSchema } from "@/lib/job-schema";
import { fetchJobText } from "@/lib/job-fetch";
import { excerptSchema,cvLines,looksSensitive } from "@/lib/cv-schema";
import { GeminiError,geminiConfig } from "@/lib/gemini";
import { analyzePosting,buildEmail,extractPosting,generateEdits,hashInput,providerMessage,readScreenshot,type CandidateCv } from "@/lib/job-ai";
import { loadJobPool,loadJobDetail } from "@/lib/job-data";
export const runtime="nodejs";export const maxDuration=90;
export async function GET(request:NextRequest){
 const member=await getMember();if(!member?.onboarded)return json({error:"Please sign in again."},401);
 try{const user=await createUserClient();const id=request.nextUrl.searchParams.get("id");if(!id)return json(await loadJobPool(user,member.id));if(!z.uuid().safeParse(id).success)return json({error:"Invalid job."},400);const detail=await loadJobDetail(user,member.id,id);return detail?json({detail}):json({error:"Job not found."},404);}catch{return json({error:"Could not load jobs. Try again."},503);}
}
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return json({error:"Request blocked. Reload and try again."},403);
 const member=await getMember();if(!member?.onboarded)return json({error:"Please sign in again."},401);
 const parsed=jobActionSchema.safeParse(await smallJson(request,2900000));if(!parsed.success)return json({error:"Invalid request. Check your fields or screenshot size."},400);
 const input=parsed.data,owner=member.id;
 try{
  const user=await createUserClient(),admin=createPrivilegedClient();
  const quota=async()=>{const q=await user.rpc("consume_ai_quota");if(q.error)throw new GeminiError("quota_unavailable",true,60);if(!q.data?.allowed)throw new GeminiError("rate_limit",true,q.data?.retry_after??60);};
  const prefResult=async()=>{const p=await user.from("preferences").select("target_titles,ranked_countries,minimum_monthly_salary,salary_currency,work_modes,seniority,preferred_companies,avoided_companies,preferred_industries,avoided_industries,restrictions,email_tone,signature").eq("owner_id",owner).single();if(p.error)throw new Error("preferences");const {signature,...preferences}=p.data;return {signature,preferences};};
  if(input.action==="fetch"){await quota();try{return json({text:await fetchJobText(input.url)});}catch{return json({error:"This site could not be read without login or redirects. Paste the job text instead, or use a screenshot."},422);}}
  if(input.action==="extract"||input.action==="ocr"){
   const {preferences}=await prefResult();await quota();
   if(input.action==="extract")return json({extracted:await extractPosting(input.text,preferences)});
   const bytes=Buffer.from(input.image,"base64");if(bytes.toString("base64")!==input.image||bytes.length>2100000||!(input.mime==="image/png"?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes[0]===255&&bytes[1]===216&&bytes[2]===255))return json({error:"Use a valid PNG or JPEG screenshot."},400);
   return json({extracted:await readScreenshot({mime:input.mime,data:input.image},preferences)});
  }
  if(input.action==="save"){
   const {posting:p,omitted}=sanitizePosting(input.posting);
   const hash=hashInput(p.posting_text.replace(/\s+/g," ").trim().toLowerCase());
   const existing=await user.from("jobs").select("id").eq("content_hash",hash).maybeSingle();if(existing.error)return json({error:"Unable to check for duplicates."},503);if(existing.data)return json({id:existing.data.id,duplicate:true});
   const saved=await admin.from("jobs").insert({...p,source_url:p.source_url||null,contact_email:p.contact_email||null,stated_salary:p.stated_salary||null,created_by:owner,content_hash:hash}).select("id").single();
   if(saved.error){if(saved.error.code==="23505"){const d=await user.from("jobs").select("id").eq("content_hash",hash).single();if(d.data)return json({id:d.data.id,duplicate:true});}return json({error:saved.error.code==="23514"&&saved.error.message.includes("Shared job pool limit")?"Shared pool limit reached (500 jobs).":saved.error.code==="23514"&&saved.error.message.includes("jobs_company_check")?"Run the Stage 5.1 optional fields database migration first.":"Could not save job."},400);}
   return json({id:saved.data.id,omitted});
  }
  const jobResult=await user.from("jobs").select("id,title,company,location,country,posting_text,requirements,stated_salary,content_hash").eq("id",input.id).maybeSingle();if(jobResult.error||!jobResult.data)return json({error:"Job not found."},404);const job=jobResult.data;
  if(input.action==="status"){
   const current=await user.from("application_statuses").select("status").eq("owner_id",owner).eq("job_id",job.id).maybeSingle();if(current.error)return json({error:"Could not read status."},503);
   const result=current.data?await user.from("application_statuses").update({status:input.status}).eq("owner_id",owner).eq("job_id",job.id):await user.from("application_statuses").insert({owner_id:owner,job_id:job.id,status:input.status});return result.error?json({error:"Could not update status. Reload and retry."},503):json({ok:true});
  }
  if(input.action==="badge"){
   const current=await user.from("job_fit_badges").select("recommended").eq("owner_id",owner).eq("job_id",job.id).maybeSingle();if(current.error)return json({error:"Could not read recommendation."},503);
   const r=current.data?await user.from("job_fit_badges").update({recommended:input.recommended}).eq("owner_id",owner).eq("job_id",job.id):await user.from("job_fit_badges").insert({owner_id:owner,job_id:job.id,recommended:input.recommended});return r.error?json({error:"Could not share recommendation."},503):json({ok:true});
  }
  if(input.action==="note"){const r=await user.from("job_notes").insert({owner_id:owner,job_id:job.id,body:input.body});return r.error?json({error:"Could not save note."},503):json({ok:true});}
  if(input.action==="delete_note"){const r=await user.from("job_notes").delete().eq("id",input.noteId).eq("owner_id",owner).eq("job_id",job.id);return r.error?json({error:"Could not delete note."},503):json({ok:true});}
  if(input.action!=="analyze"&&input.action!=="kit")return json({error:"Invalid action."},400);
  const config=geminiConfig();if(!config)return json({error:providerMessage("not_configured")},503);
  const {preferences,signature}=await prefResult();
  const docs=await user.from("cv_documents").select("id,ai_excerpt,ai_approved_at,extracted_text").eq("owner_id",owner).eq("active",true).eq("upload_state","ready").not("ai_approved_at","is",null).order("id");if(docs.error)throw new Error("cvs");
  const cvs:CandidateCv[]=docs.data.flatMap(c=>{const e=excerptSchema.safeParse(c.ai_excerpt);if(!e.success||!e.data.length||!c.extracted_text||e.data.some(l=>looksSensitive(l.text,member.displayName)||!cvLines(c.extracted_text).some(f=>f.line===l.line&&f.text===l.text)))return [];return [{id:c.id,lines:e.data}];});
  if(!cvs.length)return json({error:"Upload a CV and approve non-identifying lines in CV & ATS first."},409);
  let analysis:null|Record<string,unknown>=null;
  if(input.action==="kit"){
   const a=await user.from("job_analyses").select("id,best_cv_id,matched_requirements,input_hash,verdict").eq("owner_id",owner).eq("job_id",job.id).eq("id",input.analysisId).maybeSingle();if(a.error||!a.data)return json({error:"Analyze this job first."},409);analysis=a.data;
   const best=a.data.best_cv_id;if(!cvs.some(c=>c.id===best))return json({error:"Approve the selected CV again before drafting."},409);
  }
  const analysisHash=hashInput(["fit-v1",job.content_hash,config.model,cvs,preferences]);
  if(analysis&&analysis.input_hash!==analysisHash)return json({error:"Your CV or preferences have changed. Analyze again before drafting."},409);
  const hash=input.action==="analyze"?analysisHash:hashInput(["kit-v1",analysisHash,analysis?.id,signature]);
  const table=input.action==="analyze"?"job_analyses":"application_kits",operation=input.action==="analyze"?"analyze_job":"draft_email";
  const cached=await user.from(table).select("id").eq("owner_id",owner).eq("job_id",job.id).eq("input_hash",hash).maybeSingle();if(cached.error)throw new Error("cache");if(cached.data)return json({ok:true,cached:true});
  const claim=await admin.rpc("claim_job_ai",{p_owner:owner,p_job:job.id,p_operation:operation,p_hash:hash});if(claim.error||!claim.data)throw new Error("claim");
  if(claim.data.state==="completed")return json({ok:true,cached:true});if(claim.data.state==="queued")return json({error:"AI request queued. Retry after the timer.",retryAfter:claim.data.retry_after},429);if(claim.data.state!=="running")return json({error:"Request paused after repeated failures. Check AI settings and retry in 15 minutes."},409);
  const attempt=Number(claim.data.attempts);const queue=(changes:Record<string,unknown>)=>admin.from("ai_requests").update(changes).eq("id",claim.data.id).eq("owner_id",owner).eq("attempts",attempt).eq("state","running");
  try{
   await quota();let record:Record<string,unknown>;
   if(input.action==="analyze"){
    const fit=await analyzePosting(job,job.posting_text,cvs,preferences);const s=fit.salary;
    record={best_cv_id:fit.best_cv_id,verdict:fit.verdict,fit_score:fit.fit_score,reason:fit.reason,matched_requirements:fit.matched_requirements,missing_requirements:fit.missing_requirements,salary_kind:job.stated_salary?"posted":s?"estimate":"unknown",salary_posted_text:job.stated_salary||null,estimated_monthly_min:!job.stated_salary&&s?s.min:null,estimated_monthly_max:!job.stated_salary&&s?s.max:null,salary_currency:!job.stated_salary&&s?s.currency:null,salary_confidence:!job.stated_salary&&s?s.confidence:null,salary_basis:!job.stated_salary&&s?s.basis:null};
   }else{
    const cv=cvs.find(c=>c.id===analysis?.best_cv_id)!;const matches=fitSchema.shape.matched_requirements.parse(analysis?.matched_requirements);const email=buildEmail(job.title,job.company,matches,signature);const edits=await generateEdits(job,cv.lines,preferences);record={analysis_id:analysis!.id,...email,cv_edits:edits};
   }
   const current=await user.from("cv_documents").select("id,ai_approved_at").eq("owner_id",owner).in("id",cvs.map(c=>c.id));if(current.error||cvs.some(c=>current.data?.find(x=>x.id===c.id)?.ai_approved_at!==docs.data.find(x=>x.id===c.id)?.ai_approved_at)){await queue({state:"cancelled",lease_until:null});return json({error:"CV approval changed. Start again."},409);}
   const saved=await admin.from(table).insert({...record,owner_id:owner,job_id:job.id,input_hash:hash,model:config.model}).select("id").single();if(saved.error&&saved.error.code!=="23505")throw new GeminiError("save_failed",true);
   await queue({state:"completed",lease_until:null,result_ref:saved.data?.id??null});return json({ok:true});
  }catch(e){const failure=e instanceof GeminiError?e:new GeminiError("invalid_or_unavailable",true);const retry=Math.max(failure.retryAfter,Math.min(900,15*2**(attempt-1)));const queued=failure.temporary&&attempt<8;await queue({state:queued?"queued":"failed",lease_until:null,error_code:failure.code,next_attempt_at:new Date(Date.now()+retry*1000).toISOString()});return json({error:providerMessage(failure.code),...(queued?{retryAfter:retry}:{})},queued?429:503);}
 }catch(e){if(e instanceof GeminiError)return json({error:providerMessage(e.code),...(e.temporary?{retryAfter:Math.max(15,e.retryAfter)}:{})},e.temporary?429:503);return json({error:"The workspace is temporarily unavailable. Try again."},503);}
}
