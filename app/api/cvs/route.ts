import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { getMember } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/auth/forms";
import { json, smallJson } from "@/lib/auth/json";
import { createPrivilegedClient, createUserClient } from "@/lib/supabase/server";
import { CV_BUCKET, MAX_PDF, cvActionSchema, cvLines, excerptSchema, looksSensitive } from "@/lib/cv-schema";
import { extractPdf } from "@/lib/pdf-text";
import { geminiConfig, generateReview, GeminiError, reviewKey } from "@/lib/gemini";
import { targetTitles, countryOptions, workModes } from "@/lib/onboarding";
export const runtime="nodejs";
export const maxDuration=90;

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return json({error:"Request blocked. Reload the page and try again."},403);
  const member=await getMember();
  if (!member?.onboarded) return json({error:"Please sign in again."},401);
  const parsed=cvActionSchema.safeParse(await smallJson(request));
  if (!parsed.success) return json({error:"Invalid request. Check the file, label or selected lines."},400);
  const input=parsed.data, owner=member.id;
  try {
    const user=await createUserClient(), admin=createPrivilegedClient();
    const store=admin.storage.from(CV_BUCKET);
    if (input.action==="init") {
      const id=randomUUID(), path=owner+"/"+id+".pdf";
      const {error}=await admin.from("cv_documents").insert({id,owner_id:owner,label:input.label,original_filename:input.filename,byte_size:input.size});
      if(error) return json({error:error.code==="23514"?"CV limit reached (10 saved files or 20 uploads today). Delete an unused CV or try tomorrow.":"Could not prepare the upload."},400);
      const signed=await user.storage.from(CV_BUCKET).createSignedUploadUrl(path,{upsert:false});
      if(signed.error || !signed.data){await admin.from("cv_documents").delete().eq("id",id).eq("owner_id",owner);return json({error:"Could not create a private upload link."},503);}
      return json({id,path,token:signed.data.token});
    }
    const cvResult=await user.from("cv_documents").select("id,owner_id,storage_path,upload_state,extracted_text,ai_excerpt,ai_approved_at,byte_size,original_filename").eq("id",input.id).eq("owner_id",owner).maybeSingle();
    if(cvResult.error || !cvResult.data) return json({error:"CV not found."},404);
    const cv=cvResult.data;
    if(input.action==="finalize") {
      if(cv.upload_state==="ready") return json({ok:true});
      if(cv.upload_state!=="pending") return json({error:"This upload failed. Delete it and upload a new PDF."},409);
      const file=await store.download(cv.storage_path);
      if(file.error || !file.data) return json({error:"Upload not finished. Retry after the file has uploaded."},409);
      try {
        if(file.data.size>MAX_PDF || file.data.size!==cv.byte_size) throw new Error("invalid_pdf");
        const result=await extractPdf(new Uint8Array(await file.data.arrayBuffer()));
        const saved=await admin.from("cv_documents").update({upload_state:"ready",extracted_text:result.text,sha256:result.sha256}).eq("id",cv.id).eq("owner_id",owner).eq("upload_state","pending");
        if(saved.error) return json({error:"Could not save the extracted text. Retry processing."},503);
        return json({ok:true});
      } catch {
        const failed=await admin.from("cv_documents").update({upload_state:"failed"}).eq("id",cv.id).eq("owner_id",owner).eq("upload_state","pending").select("id").maybeSingle();
        if(failed.data) await store.remove([cv.storage_path]);
        return json({error:"Could not read a text-based PDF. Use an unlocked PDF with selectable text, up to 30 pages."},422);
      }
    }
    if(input.action==="delete") {
      const deleted=await store.remove([cv.storage_path]);
      if(deleted.error) return json({error:"Could not remove the PDF. Try again."},503);
      const result=await admin.from("cv_documents").delete().eq("id",cv.id).eq("owner_id",owner);
      return result.error?json({error:"Could not remove the CV record. Try again."},503):json({ok:true});
    }
    if(cv.upload_state!=="ready" || !cv.extracted_text) return json({error:"Process your CV first."},409);
    if(input.action==="download") {
      const result=await user.storage.from(CV_BUCKET).createSignedUrl(cv.storage_path,60,{download:cv.original_filename});
      return result.error?json({error:"Could not create a download link."},503):json({url:result.data.signedUrl});
    }
    const fullLines=cvLines(cv.extracted_text);
    if(input.action==="approve" || input.action==="revoke") {
      const selected=input.action==="approve"?fullLines.filter(l=>input.lines.includes(l.line)):[];
      if(input.action==="approve" && (selected.length!==new Set(input.lines).size || selected.some(l=>looksSensitive(l.text,member.displayName)) || !excerptSchema.safeParse(selected).success || JSON.stringify(selected).length>60000)) return json({error:"Select only short, non-identifying professional lines. Remove contact details, names and links."},400);
      const result=await admin.rpc("approve_cv_excerpt",{p_owner:owner,p_cv:cv.id,p_excerpt:selected});
      return result.error?json({error:"Could not save approval."},503):json({ok:true});
    }
    if(input.action==="review") {
      const config=geminiConfig();
      if(!config) return json({error:"AI is not configured yet. Add GEMINI_API_KEY in your private environment settings."},503);
      const excerpt=excerptSchema.safeParse(cv.ai_excerpt);
      if(!cv.ai_approved_at || !excerpt.success || !excerpt.data.length || excerpt.data.some(l=>looksSensitive(l.text,member.displayName) || !fullLines.some(f=>f.line===l.line && f.text===l.text))) return json({error:"Approve non-identifying CV lines before running AI review."},400);
      const pref=await user.from("preferences").select("target_titles,ranked_countries,work_modes").eq("owner_id",owner).single();
      if(pref.error) return json({error:"Could not read preferences."},503);
      const preferences={target_titles:targetTitles.filter(t=>pref.data.target_titles.includes(t)),ranked_countries:pref.data.ranked_countries.filter((c:string)=>countryOptions.some(v=>v===c)),work_modes:workModes.filter(t=>pref.data.work_modes.includes(t))};
      const hash=reviewKey(cv.id,config.model,excerpt.data,preferences);
      const cached=await user.from("cv_reviews").select("id").eq("owner_id",owner).eq("cv_id",cv.id).eq("input_hash",hash).maybeSingle();
      if(cached.error) return json({error:"Could not check existing reviews."},503);
      if(cached.data) return json({ok:true,cached:true});
      const claim=await admin.rpc("claim_cv_review",{p_owner:owner,p_cv:cv.id,p_hash:hash});
      if(claim.error || !claim.data) return json({error:"Could not start the review."},503);
      if(claim.data.state==="completed") return json({ok:true,cached:true});
      if(claim.data.state==="queued") return json({error:"Review queued. Retry when the timer ends.",retryAfter:claim.data.retry_after},429);
      if(claim.data.state!=="running") return json({error:"Review could not complete. Check the AI configuration and retry in 15 minutes."},409);
      const attempt=claim.data.attempts;
      const updateQueue=async (changes:Record<string,unknown>)=>admin.from("ai_requests").update(changes).eq("id",claim.data.id).eq("owner_id",owner).eq("attempts",attempt).eq("state","running");
      try {
        const quota=await user.rpc("consume_ai_quota");
        if(quota.error) throw new GeminiError("quota_unavailable",true,60);
        if(!quota.data?.allowed) throw new GeminiError("rate_limit",true,quota.data?.retry_after??60);
        const review=await generateReview(excerpt.data,preferences);
        // Do not persist a response when consent was changed during generation.
        const current=await user.from("cv_documents").select("ai_approved_at").eq("id",cv.id).eq("owner_id",owner).maybeSingle();
        if(current.error || current.data?.ai_approved_at!==cv.ai_approved_at){await updateQueue({state:"cancelled",lease_until:null});return json({error:"CV approval changed. Start a new review."},409);}
        const saved=await admin.from("cv_reviews").insert({id:randomUUID(),owner_id:owner,cv_id:cv.id,input_hash:hash,model:config.model,...review}).select("id").single();
        if(saved.error && saved.error.code!=="23505") throw new GeminiError("save_failed",true,10);
        await updateQueue({state:"completed",lease_until:null,result_ref:saved.data?.id??null});
        return json({ok:true});
      } catch(error) {
        const failure=error instanceof GeminiError?error:new GeminiError("unavailable",true);
        const retry=Math.max(failure.retryAfter,Math.min(900,15*2**(Number(attempt)-1)));
        const queued=failure.temporary && attempt<8;
        await updateQueue({state:queued?"queued":"failed",lease_until:null,error_code:failure.code,next_attempt_at:new Date(Date.now()+retry*1000).toISOString()});
        return json({error:queued?"AI is busy or temporarily unavailable. Your review is queued; retry later.":failure.code==="provider_403"||failure.code==="provider_401"?"Gemini denied access. Check your API key and free-tier project in AI Studio.":failure.code==="provider_404"?"Gemini model not found. Check GEMINI_MODEL.":"AI review could not complete. Check your Gemini API settings.",...(queued?{retryAfter:retry}:{})},queued?429:503);
      }
    }
    return json({error:"Unknown request."},400);
  } catch { return json({error:"The workspace is temporarily unavailable. Try again."},503); }
}
