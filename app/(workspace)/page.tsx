import { Dashboard } from "@/components/dashboard";
import { requireMember } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { loadJobPool } from "@/lib/job-data";
import type { JobSummary } from "@/lib/job-schema";
export default async function HomePage() { const member = await requireMember();let jobs:JobSummary[]=[];let unavailable=false;try{jobs=(await loadJobPool(await createUserClient(),member.id)).jobs;}catch{unavailable=true;}return <Dashboard displayName={member.displayName} owner={member.id} jobs={jobs} unavailable={unavailable}/>; }
