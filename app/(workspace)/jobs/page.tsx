import type { Metadata } from "next";
import { JobsWorkspace } from "@/components/jobs-workspace";
import { requireMember } from "@/lib/auth/session";
export const metadata: Metadata = { title: "Jobs" };
export default async function JobsPage() { await requireMember(); return <JobsWorkspace/>; }
