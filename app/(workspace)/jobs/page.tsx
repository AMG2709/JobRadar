import type { Metadata } from "next";
import { JobsWorkspace } from "@/components/jobs-workspace";
import { requireMember } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { loadJobPool,loadJobDetail } from "@/lib/job-data";
import type { JobSummary,JobDetail } from "@/lib/job-schema";
import {z} from "zod";
export const metadata: Metadata = { title: "Jobs" };
export default async function JobsPage({searchParams}:{searchParams:Promise<{job?:string}>}) { const member=await requireMember();const params=await searchParams;const id=z.uuid().safeParse(params.job);let jobs:JobSummary[]=[];let detail:JobDetail|null=null;let members=[{id:member.id,display_name:member.displayName}];let unavailable=false;try{const client=await createUserClient();const pool=await loadJobPool(client,member.id);jobs=pool.jobs;members=pool.members;if(id.success)detail=await loadJobDetail(client,member.id,id.data);}catch{unavailable=true;}return <JobsWorkspace key={detail?.id??"jobs"} initial={jobs} initialDetail={detail} people={members} owner={member.id} unavailable={unavailable}/>; }
