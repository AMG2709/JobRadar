import type { Metadata } from "next";
import { requireMember } from "@/lib/auth/session";
import { SuggestedWorkspace } from "@/components/suggested-workspace";
export const metadata: Metadata = { title: "Suggested jobs" };

export default async function SuggestedPage(){await requireMember();return <SuggestedWorkspace/>;}
