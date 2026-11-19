import "server-only";
import { createUserClient } from "./supabase/server";
import type { JobSummary,JobDetail } from "./job-schema";
type UserClient=Awaited<ReturnType<typeof createUserClient>>;
export async function loadJobPool(user:UserClient,owner:string):Promise<{jobs:JobSummary[];members:{id:string;display_name:string}[]}>{
 const [jobs,statuses,badges,analyses,members]=await Promise.all([
  user.from("jobs").select("id,title,company,company_key,location,country,created_at").order("created_at",{ascending:false}).limit(500),
  user.from("application_statuses").select("job_id,owner_id,status,applied_at").limit(1000),
  user.from("job_fit_badges").select("job_id,owner_id,recommended").eq("recommended",true).limit(1000),
  user.from("job_analyses").select("job_id,fit_score,verdict").eq("owner_id",owner).order("created_at",{ascending:false}).limit(1000),
  user.from("members").select("id,display_name")]);
 if([jobs,statuses,badges,analyses,members].some(r=>r.error))throw new Error("load");
 return {jobs:jobs.data!.map(j=>{const a=analyses.data!.find(a=>a.job_id===j.id);return {...j,score:a?Number(a.fit_score):null,verdict:a?.verdict??null,statuses:statuses.data!.filter(s=>s.job_id===j.id),badges:badges.data!.filter(b=>b.job_id===j.id).map(b=>b.owner_id)};}),members:members.data!};
}
export async function loadJobDetail(user:UserClient,owner:string,id:string):Promise<JobDetail|null>{
 const [job,statuses,badges,analyses,notes]=await Promise.all([
  user.from("jobs").select("id,title,company,company_key,location,country,created_at,posting_text,requirements,contact_email,source_url,stated_salary").eq("id",id).maybeSingle(),
  user.from("application_statuses").select("owner_id,status,applied_at").eq("job_id",id),
  user.from("job_fit_badges").select("owner_id").eq("job_id",id).eq("recommended",true),
  user.from("job_analyses").select("id,best_cv_id,fit_score,verdict,reason,matched_requirements,missing_requirements,salary_kind,salary_posted_text,estimated_monthly_min,estimated_monthly_max,salary_currency,salary_confidence,salary_basis,created_at").eq("owner_id",owner).eq("job_id",id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  user.from("job_notes").select("id,body,created_at").eq("owner_id",owner).eq("job_id",id).order("created_at",{ascending:false}).limit(100)]);
 if([job,statuses,badges,analyses,notes].some(r=>r.error))throw new Error("load");if(!job.data)return null;
 const a=analyses.data;let kit=null,analysis=null;
 if(a){const [cv,k]=await Promise.all([user.from("cv_documents").select("label").eq("owner_id",owner).eq("id",a.best_cv_id).maybeSingle(),user.from("application_kits").select("email_subject,email_body,cv_edits").eq("owner_id",owner).eq("job_id",id).eq("analysis_id",a.id).order("created_at",{ascending:false}).limit(1).maybeSingle()]);if(cv.error||k.error)throw new Error("load");analysis={...a,cv_label:cv.data?.label??"CV",fit_score:Number(a.fit_score)};kit=k.data;}
 return {...job.data,score:analysis?.fit_score??null,verdict:analysis?.verdict??null,statuses:statuses.data!,badges:badges.data!.map(b=>b.owner_id),analysis,kit,notes:notes.data!};
}
