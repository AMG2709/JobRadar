import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { authConfigured } from "@/lib/supabase/config";
import { createUserClient } from "@/lib/supabase/server";

export type MemberSession = { id: string; displayName: string; email: string; onboarded: boolean };

export const getMember = cache(async (): Promise<MemberSession | null> => {
  if (!authConfigured()) return null;
  try {
    const client = await createUserClient();
    // getUser verifies the session against Auth; do not trust getSession().
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || !user.email || !user.email_confirmed_at || user.is_anonymous) return null;
    // RLS rechecks the active database allowlist and bound UUID on every query.
    const { data: member, error: memberError } = await client.from("members").select("id,display_name").eq("id", user.id).maybeSingle();
    if (memberError || !member || member.id !== user.id) return null;
    const { data: preferences, error: preferencesError } = await client.from("preferences").select("owner_id").eq("owner_id", user.id).maybeSingle();
    if (preferencesError) return null;
    return { id: user.id, displayName: member.display_name, email: user.email, onboarded: Boolean(preferences) };
  } catch { return null; }
});

export async function requireMember({ onboarding = true }: { onboarding?: boolean } = {}) {
  const member = await getMember();
  if (!member) redirect("/login");
  if (onboarding && !member.onboarded) redirect("/onboarding");
  return member;
}
