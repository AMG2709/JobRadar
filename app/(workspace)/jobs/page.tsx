import type { Metadata } from "next";
import { JobsWorkspace } from "@/components/jobs-workspace";
export const metadata: Metadata = { title: "Jobs" };
export default function JobsPage() { return <JobsWorkspace/>; }
