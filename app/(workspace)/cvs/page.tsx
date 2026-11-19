import type { Metadata } from "next";
import { LockKeyhole } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { CvWorkspace } from "@/components/cv-workspace";
import { excerptSchema, reviewSchema, type CvItem } from "@/lib/cv-schema";
import { geminiConfig } from "@/lib/gemini";
import { publicSupabaseConfig } from "@/lib/supabase/config";
export const metadata: Metadata = { title: "CV & ATS" };
export default async function CvPage() {
  const member=await requireMember();
  let items:CvItem[]=[]; let unavailable=false;
  try {
    const client=await createUserClient();
    const [docs,reviews]=await Promise.all([
      client.from("cv_documents").select("id,label,original_filename,byte_size,upload_state,extracted_text,ai_excerpt,ai_approved_at,created_at").eq("owner_id",member.id).order("created_at",{ascending:false}),
      client.from("cv_reviews").select("cv_id,score,missing_keywords,section_issues,wording_issues,prioritized_edits,created_at,model").eq("owner_id",member.id).order("created_at",{ascending:false})
    ]);
    if(docs.error || reviews.error) unavailable=true;
    else items=docs.data.map(cv=>{
      const row=reviews.data.find(r=>r.cv_id===cv.id);
      const review=reviewSchema.safeParse(row);
      const excerpt=excerptSchema.safeParse(cv.ai_excerpt);
      return {...cv,ai_excerpt:excerpt.success?excerpt.data:[],review:row&&review.success?{...review.data,created_at:row.created_at,model:row.model}:null};
    });
  } catch { unavailable=true; }
  const config=publicSupabaseConfig();
  return <><PageHeader eyebrow="YOUR PROFESSIONAL PROFILE" title="CV & ATS" description="Manage your original PDFs and evidence-based ATS reviews." action={<span className="count-chip"><LockKeyhole size={16}/> Private</span>}/>
    <CvWorkspace items={items} displayName={member.displayName} configured={Boolean(geminiConfig())} unavailable={unavailable} storageUrl={config?.url??""} storageKey={config?.key??""}/>
  </>;
}
