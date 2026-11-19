import { NextRequest } from "next/server";
import { getMember } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/auth/forms";
import { json } from "@/lib/auth/json";
import { createPrivilegedClient,createUserClient } from "@/lib/supabase/server";
import { runDiscovery,configuredRegions,type Target } from "@/lib/discovery";
export const runtime="nodejs";
export const maxDuration=90;
export async function GET(){
 const member=await getMember();if(!member?.onboarded)return json({error:"Sign in again."},401);
 try{
  const user=await createUserClient();
  const [jobs,run]=await Promise.all([
   user.from("suggested_jobs").select("id,title,company,url,why_fit,score,country,location,snippet,source,salary,provider_updated_at,last_seen_at,created_at,verified").eq("owner_id",member.id).neq("source","").gte("last_seen_at",new Date(Date.now()-14*86400000).toISOString()).order("score",{ascending:false}).limit(200),
   user.from("discovery_runs").select("started_at,finished_at,state,result_count,message").eq("owner_id",member.id).maybeSingle()
  ]);
  if(jobs.error||run.error)return json({error:"Unable to load discovery. Check Stage 6 migration."},503);
  return json({jobs:jobs.data,run:run.data,markets:configuredRegions()});
 }catch{return json({error:"Unable to load discovery."},503);}
}
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return json({error:"Request blocked."},403);
 const member=await getMember();if(!member?.onboarded)return json({error:"Sign in again."},401);
 try{
  const admin=createPrivilegedClient();
  const targets=await admin.rpc("jobradar_discovery_targets");if(targets.error)return json({error:"Run the Stage 6 migration."},503);
  const target=(targets.data as Target[]).find(t=>t.owner_id===member.id);if(!target)return json({error:"Search preferences unavailable."},403);
  return json(await runDiscovery(admin,target));
 }catch{return json({error:"Discovery unavailable. Try again later."},503);}
}
