import { NextRequest } from "next/server";
import { z } from "zod";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { getMember } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/auth/forms";
import { json,smallJson } from "@/lib/auth/json";
import { createPrivilegedClient,createUserClient } from "@/lib/supabase/server";
import { CV_BUCKET, MAX_PDF, excerptSchema, cvLines, looksSensitive } from "@/lib/cv-schema";
export const runtime="nodejs";
export const maxDuration=60;
const schema=z.object({cvId:z.uuid(),jobId:z.uuid().optional(),analysisId:z.uuid().optional(),lines:z.array(z.number().int().positive()).min(1).max(12),confirmed:z.literal(true),allowReflow:z.boolean().default(false)});
const editsSchema=z.array(z.object({line:z.number().int().positive(),original:z.string().max(1200),replacement:z.string().max(1200)})).max(12);
const tokens=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}+#]+/gu)??[];
const connectors=new Set("a an the and or for to in of by from with on across as".split(" "));
function safeReplacement(original:string,replacement:string){const facts=(s:string)=>tokens(s).filter(w=>!connectors.has(w)).sort().join("|");return original!==replacement&&facts(original)===facts(replacement)&&!/[\r\n\x00-\x1f]/.test(replacement);}
class PdfFailure extends Error{constructor(public code:string){super(code);}}
function render(input:unknown):Promise<unknown>{return new Promise((resolve,reject)=>{
 const local=join(process.cwd(),".venv-pdf/bin/python"),python=process.env.PDF_PYTHON|| (existsSync(local)?local:"python3"),script=join(process.cwd(),"scripts/tailor_pdf.py");
 if(!existsSync(script)){reject(new PdfFailure("SCRIPT_MISSING"));return;}
 const child=spawn(python,[script],{env:{PATH:process.env.PATH??"",LANG:"C.UTF-8",NODE_ENV:process.env.NODE_ENV,PYTHONUTF8:"1"},stdio:["pipe","pipe","ignore"]});
 let output="";const timer=setTimeout(()=>{child.kill();reject(new PdfFailure("TIMEOUT"));},45000);
 child.stdout.setEncoding("utf8");child.stdout.on("data",chunk=>{output+=chunk;if(output.length>16*1024*1024){child.kill();reject(new PdfFailure("OUTPUT_LIMIT"));}});
 child.on("error",()=>{clearTimeout(timer);reject(new PdfFailure("PYTHON_START"));});child.stdin.on("error",()=>{});
 child.on("close",code=>{clearTimeout(timer);try{const data=JSON.parse(output);if(code!==0){const allowed=["IMPORT","PDF_OPEN","PDF_PROCESS","PDF_WRITE"];throw new PdfFailure(allowed.includes(data?.error)?data.error:"PYTHON_EXIT");}resolve(data);}catch(e){reject(e instanceof PdfFailure?e:new PdfFailure(code!==0?"PYTHON_EXIT":"OUTPUT_INVALID"));}});
 child.stdin.end(JSON.stringify(input));
});}
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return json({error:"Request blocked."},403);
 const member=await getMember();if(!member?.onboarded)return json({error:"Sign in again."},401);
 const p=schema.safeParse(await smallJson(request));if(!p.success)return json({error:"Select and confirm edits first."},400);
 const {cvId,jobId,analysisId,lines}=p.data;const owner=member.id;
 try{const user=await createUserClient();const admin=createPrivilegedClient();
 const result=await user.from("cv_documents").select("id,storage_path,ai_approved_at,ai_excerpt,extracted_text,byte_size,upload_state,original_filename").eq("owner_id",owner).eq("id",cvId).maybeSingle();const cv=result.data;
 if(result.error||!cv||cv.upload_state!=="ready"||!cv.ai_approved_at)return json({error:"Approved CV not found."},404);
 let raw:unknown;
 if(jobId){if(!analysisId)return json({error:"Analyze the job first."},400);const a=await user.from("job_analyses").select("id").eq("owner_id",owner).eq("job_id",jobId).eq("id",analysisId).eq("best_cv_id",cvId).maybeSingle();if(!a.data)return json({error:"Analysis not found."},404);const k=await user.from("application_kits").select("cv_edits").eq("owner_id",owner).eq("job_id",jobId).eq("analysis_id",analysisId).order("created_at",{ascending:false}).limit(1).maybeSingle();raw=k.data?.cv_edits;}
 else{const r=await user.from("cv_reviews").select("prioritized_edits").eq("owner_id",owner).eq("cv_id",cvId).order("created_at",{ascending:false}).limit(1).maybeSingle();raw=r.data?.prioritized_edits;}
 const parsed=editsSchema.safeParse(raw),approved=excerptSchema.safeParse(cv.ai_excerpt);if(!parsed.success||!approved.success)return json({error:"Generate current CV suggestions first."},409);
 const selected=parsed.data.filter(e=>lines.includes(e.line));const actual=cvLines(cv.extracted_text??"");
 if(selected.length!==new Set(lines).size||new Set(selected.map(e=>e.line)).size!==selected.length||selected.some(e=>!approved.data.some(l=>l.line===e.line&&l.text===e.original)||!actual.some(l=>l.line===e.line&&l.text===e.original)||looksSensitive(e.original,member.displayName)||!safeReplacement(e.original,e.replacement)))return json({error:"Some selected edits are stale or change facts. Deselect them or generate fresh suggestions."},409);
 const f=await admin.storage.from(CV_BUCKET).download(cv.storage_path);if(f.error||!f.data||f.data.size>MAX_PDF||f.data.size!==cv.byte_size)return json({error:"Original PDF unavailable."},409);
 const rendered=z.object({pdf:z.string().max(15000000),applied:z.array(z.number()),skipped:z.array(z.number()),mode:z.enum(["original","reflow"])}).parse(await render({pdf:Buffer.from(await f.data.arrayBuffer()).toString("base64"),edits:selected,allowReflow:p.data.allowReflow,sourceText:p.data.allowReflow?cv.extracted_text:undefined}));
 const current=await user.from("cv_documents").select("ai_approved_at").eq("owner_id",owner).eq("id",cvId).maybeSingle();if(current.data?.ai_approved_at!==cv.ai_approved_at)return json({error:"Approval changed. Try again."},409);
 if(!rendered.applied.length)return json({error:"No selected line could be changed without risking the PDF layout. Try another edit or use the original editable CV document.",skipped:rendered.skipped},422);
 const filename=(cv.original_filename||"CV.pdf").replace(/[\x00-\x1f/\\:*?"<>|]/g,"_").replace(/\.pdf$/i,"").trim().slice(0,180)||"CV";
 return json({...rendered,filename:filename+".pdf"});
 }catch(e){const code=e instanceof PdfFailure?e.code:e instanceof z.ZodError?"OUTPUT_SCHEMA":"REQUEST_FAILED";console.warn("TAILOR_PDF",code);return json({error:`Could not generate the PDF safely (${code}).`},503);}
}
