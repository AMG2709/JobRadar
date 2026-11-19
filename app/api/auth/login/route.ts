import { NextRequest } from "next/server";
import { z } from "zod";
import { authConfigured, appOrigin } from "@/lib/supabase/config";
import { createPrivilegedClient, createUserClient } from "@/lib/supabase/server";
import { postRedirect, rejectForm, sameOrigin, smallForm } from "@/lib/auth/forms";

const emailSchema = z.email().max(320).transform(value => value.trim().toLowerCase());

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return rejectForm();
  if (!authConfigured()) return postRedirect("/login?status=unavailable", request);
  const form = await smallForm(request);
  const email = emailSchema.safeParse(form?.get("email")?.trim());
  if (!email.success) return postRedirect("/login?status=invalid", request);
  // Identical outward response for an unapproved address, a disabled member,
  // a throttled request, or successful sending. No account enumeration.
  const generic = () => postRedirect("/login?status=sent", request);
  try {
    const admin = createPrivilegedClient();
    const { data: allowed, error } = await admin.rpc("jobradar_claim_magic_link", { p_email: email.data });
    if (error) return postRedirect("/login?status=unavailable", request);
    if (!allowed) return generic();
    const client = await createUserClient();
    // The database allowlist has already been checked and claimed atomically.
    // shouldCreateUser=false also independently disables public creation.
    await client.auth.signInWithOtp({ email: email.data, options: { shouldCreateUser: false, emailRedirectTo: `${appOrigin()}/auth/confirm` } });
    return generic();
  } catch { return generic(); }
}
