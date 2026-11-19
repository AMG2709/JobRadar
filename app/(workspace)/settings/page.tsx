import type { Metadata } from "next";
import { SettingsWorkspace } from "@/components/settings-workspace";
import { requireMember } from "@/lib/auth/session";
export const metadata: Metadata = { title: "Settings" };
export default async function SettingsPage() { const member = await requireMember(); return <SettingsWorkspace displayName={member.displayName} email={member.email}/>; }
