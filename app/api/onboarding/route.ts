import { NextRequest } from "next/server";
import { getMember } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { sameOrigin, rejectForm, postRedirect, smallForm } from "@/lib/auth/forms";
import { onboardingSchema } from "@/lib/onboarding";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return rejectForm();
  const member = await getMember();
  if (!member) return postRedirect("/login", request);
  if (member.onboarded) return postRedirect("/", request);
  const form = await smallForm(request);
  if (!form) return postRedirect("/onboarding?status=invalid", request);
  const result = onboardingSchema.safeParse({ titles: form.getAll("titles"), countries: form.getAll("countries"), modes: form.getAll("modes"), contactEmail: form.get("contactEmail") ?? "", signature: form.get("signature") ?? "" });
  if (!result.success) return postRedirect("/onboarding?status=invalid", request);
  try {
    const client = await createUserClient();
    const { error } = await client.from("preferences").insert({
      owner_id: member.id, target_titles: result.data.titles, ranked_countries: result.data.countries,
      work_modes: result.data.modes, contact_email: result.data.contactEmail || member.email, signature: result.data.signature
    });
    if (error && error.code !== "23505") return postRedirect("/onboarding?status=save_failed", request);
    return postRedirect("/", request);
  } catch { return postRedirect("/onboarding?status=save_failed", request); }
}
