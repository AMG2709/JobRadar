import type { Metadata } from "next";
import { JobsWorkspace } from "@/components/jobs-workspace";
import { requireMember } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { loadJobPool } from "@/lib/job-data";
import type { JobSummary } from "@/lib/job-schema";
export const metadata: Metadata = { title: "Jobs" };
export default async function JobsPage() { const member=await requireMember();let jobs:JobSummary[]=[];let members=[{id:member.id,display_name:member.displayName}];let unavailable=false;try{const pool=await loadJobPool(await createUserClient(),member.id);jobs=pool.jobs;members=pool.members;}catch{unavailable=true;}return <JobsWorkspace initial={jobs} people={members} owner={member.id} unavailable={unavailable}/>; }
