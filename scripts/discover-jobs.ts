import { createClient } from "@supabase/supabase-js";
import { configuredRegions,runDiscovery,type Target } from "../lib/discovery";
async function main(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),secret=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
 if(!url||!secret||!configuredRegions().length)throw new Error("Missing scheduler configuration.");
 const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/")throw new Error("Invalid database URL.");
 const admin=createClient(u.origin,secret,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const targets=await admin.rpc("jobradar_discovery_targets");if(targets.error)throw new Error("Discovery migration unavailable.");
 for(const target of targets.data as Target[]){
  const result=await runDiscovery(admin,target);
  console.log("Discovery:",result.state,result.count);
  if(result.state==="failed")process.exitCode=1;
 }
}
main().catch(()=>{console.error("Discovery could not start. Check the private configuration and database migration.");process.exitCode=1;});
